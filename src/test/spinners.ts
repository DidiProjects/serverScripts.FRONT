/** Fails when a field draws the browser's increment arrows (an input of type number). */
export function expectNoSpinners() {
  expect(document.querySelectorAll('input[type="number"]')).toHaveLength(0)
}
