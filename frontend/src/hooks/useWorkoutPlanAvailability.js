import { useCallback, useEffect, useState } from 'react';
import { fetchActiveWorkoutPlan } from '../services/workoutPlanService';

export default function useWorkoutPlanAvailability(planId) {
  const [availability, setAvailability] = useState({ status: 'loading', activePlan: null });
  const [attempt, setAttempt] = useState(0);

  const setActivePlan = useCallback((plan) => {
    setAvailability({ status: plan ? 'active' : 'inactive', activePlan: plan });
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    fetchActiveWorkoutPlan(controller.signal, planId)
      .then((plan) => {
        if (!controller.signal.aborted) setActivePlan(plan);
      })
      .catch(() => {
        if (!controller.signal.aborted) setAvailability({ status: 'unavailable', activePlan: null });
      });

    return () => controller.abort();
  }, [planId, attempt, setActivePlan]);

  const retry = () => {
    setAvailability({ status: 'loading', activePlan: null });
    setAttempt((current) => current + 1);
  };

  return { ...availability, setActivePlan, retry };
}
