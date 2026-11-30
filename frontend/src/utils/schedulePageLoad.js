export function schedulePageLoad(load) {
  const timer = setTimeout(load, 0);
  return () => clearTimeout(timer);
}
