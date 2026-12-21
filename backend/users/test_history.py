from datetime import date, datetime, timedelta, timezone

from django.test import TestCase
from rest_framework.test import APIClient

from .history_service import (
    build_history,
    exercise_history_data,
    exercise_history_overview_data,
    history_session_data,
    plan_history_detail_data,
)
from .models import CustomUser, LoginDay, UserWorkoutPlan, WorkoutPlanDaySession, WorkoutSession
from .workout_plan_views import plan_schedule


class HistoryTests(TestCase):
    def setUp(self):
        self.user = CustomUser.objects.create_user(username='history-user', password='test-pass')
        self.other_user = CustomUser.objects.create_user(username='other-history-user')
        self.now = datetime(2026, 9, 12, 4, tzinfo=timezone.utc)

    def session(self, key, exercise, when, duration=60, accuracy=90, status='completed', user=None):
        return WorkoutSession.objects.create(
            user=user or self.user,
            session_id=key,
            exercise=exercise,
            exercise_name=exercise.replace('-', ' ').title(),
            metric_type='time' if exercise == 'plank' else 'reps',
            status=status,
            completed_at=when,
            duration=duration,
            sets_completed=3,
            accuracy=accuracy,
            configuration={'totalSets': 3, 'holdSecondsPerSet': 20} if exercise == 'plank' else {'totalSets': 3, 'repsPerSet': 10},
        )

    def test_all_time_metrics_use_only_supported_completed_user_sessions(self):
        self.session('old-squat', 'squat', self.now - timedelta(days=100), 90, 80)
        self.session('plank', 'plank', self.now - timedelta(days=1), 150, 100)
        self.session('ended', 'lunge', self.now, 999, 1, 'ended')
        self.session('legacy-sit-up', 'sit-up', self.now, 999, 1)
        self.session('other', 'squat', self.now, 999, 1, user=self.other_user)
        for offset in [9, 8, 7, 3, 2, 1, 0]:
            LoginDay.objects.create(user=self.user, date=date(2026, 9, 12) - timedelta(days=offset))

        complete_plan = UserWorkoutPlan.objects.create(
            user=self.user,
            plan_id='beginner-full-body',
            start_date=date(2026, 8, 3),
            completed_at=self.now,
        )
        complete_plan.completed_workout_ids = [item['id'] for item in plan_schedule(complete_plan)]
        complete_plan.save(update_fields=['completed_workout_ids'])
        incomplete_plan = UserWorkoutPlan.objects.create(
            user=self.user,
            plan_id='lower-body-focus',
            start_date=date(2026, 8, 4),
            completed_at=self.now,
        )
        incomplete_plan.completed_workout_ids = [item['id'] for item in plan_schedule(incomplete_plan)[:11]]
        incomplete_plan.save(update_fields=['completed_workout_ids'])

        result = build_history(self.user, today=date(2026, 9, 12))

        self.assertEqual(result['stats'], {
            'totalWorkouts': 2,
            'totalDuration': 240,
            'workoutPlansCompleted': 1,
            'averageAccuracy': 90.0,
            'bestStreak': 4,
        })
        self.assertEqual([item['exercise'] for item in result['sessions']['items']], ['plank', 'squat'])
        self.assertEqual(result['topExercises'][0]['sessions'], 1)
        self.assertEqual(sum(day['count'] for day in result['activityOverview']), 1)
        self.assertEqual(result['sessions']['items'][0]['planName'], None)
        self.assertEqual(result['achievements']['longestWorkout']['duration'], 150)
        self.assertEqual(result['achievements']['bestAccuracy']['accuracy'], 100)
        self.assertEqual(result['achievements']['bestStreak']['days'], 4)

    def test_search_pagination_and_endpoint_authentication(self):
        for index in range(9):
            self.session(
                f'squat-{index}',
                'squat',
                self.now - timedelta(hours=index),
            )
        self.session('plank', 'plank', self.now + timedelta(minutes=1))

        first_page = build_history(self.user, page=1, today=date(2026, 9, 12))
        self.assertEqual(first_page['sessions']['totalPages'], 2)
        self.assertEqual(first_page['sessions']['items'][0]['exercise'], 'plank')
        search_result = build_history(self.user, search='PLANK', page=4, today=date(2026, 9, 12))
        self.assertEqual(search_result['sessions']['page'], 1)
        self.assertEqual(search_result['sessions']['totalItems'], 1)
        oldest_first = build_history(self.user, sort='oldest', today=date(2026, 9, 12))
        self.assertEqual(oldest_first['sessions']['items'][0]['id'], 'squat-8')

        anonymous = APIClient().get('/api/users/history/')
        self.assertIn(anonymous.status_code, [401, 403])
        client = APIClient()
        client.force_authenticate(self.user)
        response = client.get('/api/users/history/?search=squat&page=2')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['sessions']['page'], 2)

    def test_session_detail_returns_saved_data_and_enforces_ownership(self):
        session = self.session('selected-squat', 'squat', self.now, 680, 94)
        session.total_reps = 30
        session.correct_reps = 28
        session.incorrect_reps = 2
        session.set_results = [
            {'setNum': 1, 'goodReps': 10, 'badReps': 0, 'accuracy': 100},
            {'setNum': 2, 'goodReps': 9, 'badReps': 1, 'accuracy': 90},
        ]
        session.form_issues = [
            {'issueId': 'squat:insufficient-depth', 'label': 'Incomplete Squat Depth', 'count': 1, 'advice': 'Lower with control.'},
        ]
        session.feedback = {
            'feedbackParagraph': 'Your saved feedback.',
            'issueFeedback': [{'issueId': 'squat:insufficient-depth', 'advice': 'Use the saved advice.'}],
        }
        session.save(update_fields=[
            'total_reps', 'correct_reps', 'incorrect_reps', 'set_results', 'form_issues', 'feedback',
        ])

        detail = history_session_data(self.user, 'selected-squat')
        self.assertEqual(detail['id'], 'selected-squat')
        self.assertEqual(detail['totalReps'], 30)
        self.assertEqual(detail['setResults'], session.set_results)
        self.assertEqual(detail['formIssues'], session.form_issues)
        self.assertEqual(detail['feedback'], session.feedback)

        client = APIClient()
        client.force_authenticate(self.user)
        response = client.get('/api/users/history/sessions/selected-squat/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['session']['feedback'], session.feedback)

        other_client = APIClient()
        other_client.force_authenticate(self.other_user)
        self.assertEqual(other_client.get('/api/users/history/sessions/selected-squat/').status_code, 404)
        self.assertEqual(history_session_data(self.user, 'missing-session'), None)

    def test_plan_history_requires_activity_and_withholds_partial_day_results(self):
        unused = UserWorkoutPlan.objects.create(
            user=self.user,
            plan_id='lower-body-focus',
            start_date=date(2026, 9, 14),
        )
        plan = UserWorkoutPlan.objects.create(
            user=self.user,
            plan_id='beginner-full-body',
            start_date=date(2026, 9, 14),
        )
        day = WorkoutPlanDaySession.objects.create(
            user=self.user,
            plan=plan,
            session_id=f'plan-{plan.pk}-week-1-monday',
            workout_id='week-1-monday',
            week=1,
            workout_day='Monday',
            scheduled_date=date(2026, 9, 14),
            current_exercise_index=1,
            exercises=[
                {
                    'exerciseId': 'squat', 'name': 'Squat', 'metricType': 'reps',
                    'setsRequired': 3, 'repsPerSet': 10, 'completedSets': 2,
                    'results': [{'sessionResultId': 'plan-squat-set-1'}, {'sessionResultId': 'plan-squat-set-2'}],
                },
                {
                    'exerciseId': 'push-up', 'name': 'Push-up', 'metricType': 'reps',
                    'setsRequired': 3, 'repsPerSet': 8, 'completedSets': 1,
                    'results': [{'sessionResultId': 'plan-push-up-set-1'}],
                },
            ],
        )
        plan_result = self.session('plan-squat-set-1', 'squat', self.now)
        plan_result.workout_plan_day_session = day
        plan_result.save(update_fields=['workout_plan_day_session'])

        result = build_history(self.user, today=date(2026, 9, 14))

        self.assertEqual(result['stats']['totalWorkouts'], 0)
        self.assertEqual([item['instanceId'] for item in result['planHistory']], [plan.pk])
        self.assertEqual(result['planHistory'][0]['daySessions'][0]['currentExerciseIndex'], 1)
        self.assertNotIn(unused.pk, [item['instanceId'] for item in result['planHistory']])
        self.assertEqual(plan_history_detail_data(self.user, plan.pk)['daySessions'][0]['savedSummaryIds'], [])

        day.status = WorkoutPlanDaySession.STATUS_COMPLETED
        day.completed_at = self.now
        day.save(update_fields=['status', 'completed_at'])
        plan.completed_workout_ids = ['week-1-monday']
        plan.save(update_fields=['completed_workout_ids'])

        published = build_history(self.user, today=date(2026, 9, 14))
        self.assertEqual(published['stats']['totalWorkouts'], 1)
        self.assertEqual(published['sessions']['items'][0]['id'], 'plan-squat-set-1')
        saved_ids = plan_history_detail_data(self.user, plan.pk)['daySessions'][0]['savedSummaryIds']
        self.assertEqual(saved_ids, ['plan-squat-set-1'])

    def test_plan_history_detail_is_instance_scoped_and_owned(self):
        first = UserWorkoutPlan.objects.create(
            user=self.user,
            plan_id='beginner-full-body',
            start_date=date(2026, 9, 14),
        )
        second = UserWorkoutPlan.objects.create(
            user=self.other_user,
            plan_id='beginner-full-body',
            start_date=date(2026, 9, 21),
        )
        for plan, key, scheduled in [
            (first, 'first-plan-day', date(2026, 9, 14)),
            (second, 'other-plan-day', date(2026, 9, 21)),
        ]:
            WorkoutPlanDaySession.objects.create(
                user=plan.user,
                plan=plan,
                session_id=key,
                workout_id='week-1-monday',
                week=1,
                workout_day='Monday',
                scheduled_date=scheduled,
                exercises=[{
                    'exerciseId': 'squat', 'name': 'Squat', 'metricType': 'reps',
                    'setsRequired': 3, 'repsPerSet': 10, 'completedSets': 0, 'results': [],
                }],
            )

        self.assertEqual(plan_history_detail_data(self.user, first.pk)['instanceId'], first.pk)
        self.assertIsNone(plan_history_detail_data(self.user, second.pk))

        client = APIClient()
        client.force_authenticate(self.user)
        self.assertEqual(client.get(f'/api/users/history/plans/{first.pk}/').status_code, 200)
        self.assertEqual(client.get(f'/api/users/history/plans/{second.pk}/').status_code, 404)

    def test_completed_plan_set_results_are_immutable_on_repeated_saves(self):
        plan = UserWorkoutPlan.objects.create(
            user=self.user,
            plan_id='beginner-full-body',
            start_date=date(2026, 9, 14),
        )
        day = WorkoutPlanDaySession.objects.create(
            user=self.user,
            plan=plan,
            session_id=f'plan-{plan.pk}-week-1-monday',
            workout_id='week-1-monday',
            week=1,
            workout_day='Monday',
            scheduled_date=date(2026, 9, 14),
            exercises=[{
                'exerciseId': 'squat', 'name': 'Squat', 'metricType': 'reps',
                'setsRequired': 3, 'repsPerSet': 10, 'completedSets': 0, 'results': [],
            }],
        )
        client = APIClient()
        client.force_authenticate(self.user)
        payload = {
            'id': 'immutable-plan-set',
            'exercise': {'id': 'squat', 'name': 'Squat'},
            'metricType': 'reps',
            'status': 'completed',
            'completedAt': self.now.isoformat(),
            'duration': 30,
            'setsCompleted': 1,
            'accuracy': 93,
            'correctReps': 10,
            'incorrectReps': 0,
            'totalReps': 10,
            'config': {'totalSets': 1, 'repsPerSet': 10},
            'workoutContext': {
                'source': 'workout-plan',
                'workoutSessionId': day.session_id,
                'planInstanceId': plan.pk,
                'workoutId': day.workout_id,
            },
        }
        self.assertEqual(client.post('/api/users/sessions/complete/', payload, format='json').status_code, 200)

        repeated = {**payload, 'accuracy': 1, 'correctReps': 1, 'feedback': {'feedbackParagraph': 'Saved later.'}}
        self.assertEqual(client.post('/api/users/sessions/complete/', repeated, format='json').status_code, 200)

        saved = WorkoutSession.objects.get(user=self.user, session_id='immutable-plan-set')
        self.assertEqual(saved.workout_plan_day_session_id, day.pk)
        self.assertEqual(saved.accuracy, 93)
        self.assertEqual(saved.correct_reps, 10)
        self.assertEqual(saved.feedback, {'feedbackParagraph': 'Saved later.'})

    def test_by_exercise_overview_keeps_five_fixed_cards_and_real_totals(self):
        older = self.session('squat-older', 'squat', self.now - timedelta(days=2), 120, 80)
        older.total_reps = 20
        older.save(update_fields=['total_reps'])
        newer = self.session('squat-newer', 'squat', self.now, 180, None)
        newer.total_reps = 30
        newer.save(update_fields=['total_reps'])
        plank = self.session('plank-history', 'plank', self.now - timedelta(days=1), 90, 95)
        plank.total_hold_time = 60
        plank.save(update_fields=['total_hold_time'])
        self.session('other-squat', 'squat', self.now, user=self.other_user)

        exercises = exercise_history_overview_data(self.user)

        self.assertEqual([item['exercise'] for item in exercises], [
            'squat', 'push-up', 'plank', 'lunge', 'leg-raise',
        ])
        squat = exercises[0]
        self.assertEqual(squat['sessions'], 2)
        self.assertEqual(squat['averageAccuracy'], 80)
        self.assertEqual(squat['totalReps'], 50)
        self.assertEqual(squat['lastPerformed'], newer.completed_at.isoformat())
        self.assertEqual(exercises[1]['sessions'], 0)
        self.assertIsNone(exercises[1]['averageAccuracy'])
        self.assertEqual(exercises[1]['totalReps'], 0)
        self.assertEqual(exercises[2]['totalHoldTime'], 60)
        self.assertIsNone(exercises[2]['totalReps'])

    def test_by_exercise_detail_is_all_time_newest_first_and_paginated(self):
        older = self.session('detail-older', 'lunge', self.now - timedelta(days=3), 100, 84)
        older.total_reps = 16
        older.save(update_fields=['total_reps'])
        newer = self.session('detail-newer', 'lunge', self.now, 200, 96)
        newer.total_reps = 20
        newer.save(update_fields=['total_reps'])
        self.session('not-lunge', 'squat', self.now + timedelta(minutes=1), 999, 100)

        first_page = exercise_history_data(self.user, 'lunge', page=1, page_size=1, today=date(2026, 9, 12))

        self.assertEqual(first_page['stats'], {
            'totalSessions': 2,
            'averageAccuracy': 90.0,
            'bestAccuracy': 96,
            'totalDuration': 300,
            'totalReps': 36,
            'totalHoldTime': None,
        })
        self.assertEqual(first_page['sessions']['items'][0]['id'], 'detail-newer')
        self.assertEqual(first_page['sessions']['totalPages'], 2)
        self.assertEqual([point['accuracy'] for point in first_page['analytics']['accuracyTrend']], [84, 96])
        self.assertEqual(first_page['analytics']['accuracyChange'], 12)
        self.assertEqual(first_page['analytics']['personalBests']['accuracy']['value'], 96)
        self.assertEqual(first_page['analytics']['personalBests']['volume']['value'], 20)
        self.assertEqual(first_page['analytics']['personalBests']['duration']['value'], 200)
        self.assertEqual(sum(sum(row['days']) for row in first_page['analytics']['workoutFrequency']), 2)
        second_page = exercise_history_data(self.user, 'lunge', page=2, page_size=1)
        self.assertEqual(second_page['sessions']['items'][0]['id'], 'detail-older')
        self.assertIsNone(exercise_history_data(self.user, 'sit-up'))

    def test_by_exercise_endpoints_are_owned_and_withhold_partial_plan_results(self):
        plan = UserWorkoutPlan.objects.create(
            user=self.user,
            plan_id='beginner-full-body',
            start_date=date(2026, 9, 14),
        )
        day = WorkoutPlanDaySession.objects.create(
            user=self.user,
            plan=plan,
            session_id='exercise-partial-day',
            workout_id='week-1-monday',
            week=1,
            workout_day='Monday',
            scheduled_date=date(2026, 9, 14),
            exercises=[],
        )
        partial = self.session('partial-squat-result', 'squat', self.now)
        partial.workout_plan_day_session = day
        partial.total_reps = 10
        partial.save(update_fields=['workout_plan_day_session', 'total_reps'])

        client = APIClient()
        client.force_authenticate(self.user)
        overview = client.get('/api/users/history/exercises/')
        detail = client.get('/api/users/history/exercises/squat/')
        self.assertEqual(overview.status_code, 200)
        self.assertEqual(overview.data['exercises'][0]['sessions'], 0)
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.data['sessions']['totalItems'], 0)
        self.assertEqual(client.get('/api/users/history/exercises/sit-up/').status_code, 404)
        self.assertIn(APIClient().get('/api/users/history/exercises/').status_code, [401, 403])

        day.status = WorkoutPlanDaySession.STATUS_COMPLETED
        day.completed_at = self.now
        day.save(update_fields=['status', 'completed_at'])
        published = client.get('/api/users/history/exercises/squat/')
        self.assertEqual(published.data['sessions']['items'][0]['id'], 'partial-squat-result')

        other_client = APIClient()
        other_client.force_authenticate(self.other_user)
        self.assertEqual(other_client.get('/api/users/history/exercises/squat/').data['sessions']['totalItems'], 0)
