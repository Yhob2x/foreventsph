import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
})

// jsdom has no layout, so scrollIntoView is missing; the profile editor calls it.
Element.prototype.scrollIntoView = function scrollIntoView() {}
