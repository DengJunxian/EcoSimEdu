type Neighborhood = { before: readonly [number, number]; after: readonly [number, number] };

export function membershipChanged(neighbor: Neighborhood) {
  // A single household moves; each stationary neighbor can gain or lose only that household.
  return neighbor.before[1] !== neighbor.after[1];
}

export function neighborhoodScope(neighbors?: readonly Neighborhood[]) {
  if (!neighbors) return "原址和新址周围的邻居记录缺失。";
  const changed = neighbors.filter(membershipChanged).length;
  return `原址或新址周围共有 ${neighbors.length} 户，其中 ${changed} 户的邻居成员改变。`;
}
