import squatPhoto from '../../images/exercise-card-squat.png';
import pushUpPhoto from '../../images/exercise-card-push-up.png';
import lungePhoto from '../../images/exercise-card-lunge.png';
import squatIcon from '../../images/icon-squat.png';
import pushUpIcon from '../../images/icon-push-up.png';
import plankIcon from '../../images/icon-plank.png';
import lungeIcon from '../../images/icon-lunge.png';
import legRaiseIcon from '../../images/icon-leg-raise.png';
import { beginnerFullBodyPlan } from './details/beginnerFullBodyData';
import { lowerBodyFocusPlan } from './details/lowerBodyFocusData';
import { coreUpperBodyPlan } from './details/coreUpperBodyData';

const workoutDays = (plan) => plan.weeks[0].map(({ day }) => day.slice(0, 3)).join(', ');

export const workoutPlans = [
  {
    slug: 'beginner-full-body',
    detailsRoute: '/workout-plans/beginner-full-body',
    level: 'Beginner',
    title: 'Beginner Full Body',
    description: 'A full-body routine that rotates through all five PoseFit exercises.',
    workoutDays: workoutDays(beginnerFullBodyPlan),
    duration: '30-45 min',
    length: '4 Weeks',
    image: squatPhoto,
    imageAlt: 'Athlete demonstrating a squat',
    exercises: [
      { id: 'squat', name: 'Squat', icon: squatIcon },
      { id: 'push-up', name: 'Push-up', icon: pushUpIcon },
      { id: 'plank', name: 'Plank', icon: plankIcon },
      { id: 'lunge', name: 'Lunge', icon: lungeIcon },
      { id: 'leg-raise', name: 'Leg Raise', icon: legRaiseIcon },
    ],
  },
  {
    slug: 'lower-body-focus',
    detailsRoute: '/workout-plans/lower-body-focus',
    level: 'Intermediate',
    title: 'Lower Body Focus',
    description: 'Squats and lunges for your legs and glutes, with plank holds for your core.',
    workoutDays: workoutDays(lowerBodyFocusPlan),
    duration: '30-40 min',
    length: '4 Weeks',
    image: lungePhoto,
    imageAlt: 'Athlete demonstrating a lunge',
    exercises: [
      { id: 'squat', name: 'Squat', icon: squatIcon },
      { id: 'lunge', name: 'Lunge', icon: lungeIcon },
      { id: 'plank', name: 'Plank', icon: plankIcon },
    ],
  },
  {
    slug: 'core-upper-body',
    detailsRoute: '/workout-plans/core-upper-body',
    level: 'Intermediate',
    title: 'Core & Upper Body',
    description: 'Push-ups for your upper body, plus plank holds and leg raises for your core.',
    workoutDays: workoutDays(coreUpperBodyPlan),
    duration: '25-40 min',
    length: '4 Weeks',
    image: pushUpPhoto,
    imageAlt: 'Athlete demonstrating a push-up',
    exercises: [
      { id: 'push-up', name: 'Push-up', icon: pushUpIcon },
      { id: 'plank', name: 'Plank', icon: plankIcon },
      { id: 'leg-raise', name: 'Leg Raise', icon: legRaiseIcon },
    ],
  },
];

export const workoutPlanLevels = [...new Set(workoutPlans.map(({ level }) => level))];

export const workoutPlanSortOptions = [
  { value: 'recommended', label: 'Recommended' },
  { value: 'name', label: 'Name A-Z' },
  { value: 'duration', label: 'Shortest workout' },
];

export function workoutPlanCatalogParams(search) {
  const source = new URLSearchParams(search);
  const params = new URLSearchParams();
  const level = source.get('level');
  const sort = source.get('sort');
  if (workoutPlanLevels.some((item) => item.toLowerCase() === level)) params.set('level', level);
  if (sort !== 'recommended' && workoutPlanSortOptions.some((option) => option.value === sort)) params.set('sort', sort);
  return params;
}
