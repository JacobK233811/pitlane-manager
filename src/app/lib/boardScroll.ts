// The pipeline board is wider than a laptop window. These values tell the
// board when to show its sideways scroll hint.
export function boardScrollState(scrollLeft: number, scrollWidth: number, clientWidth: number) {
  return {
    // One pixel of slack, so rounding never hides the hint on a wide screen.
    scrollable: scrollWidth > clientWidth + 1,
    atEnd: scrollLeft + clientWidth >= scrollWidth - 1,
  }
}
