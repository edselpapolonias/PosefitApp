export function formatTime(seconds) {
    return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

export function formatCountedReps(counted, goal) {
    if (counted === null) return '—';
    return goal == null ? String(counted) : `${counted} / ${goal}`;
}
