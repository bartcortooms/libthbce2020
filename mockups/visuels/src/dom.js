// The app's helpers, except that a class attribute adds to the classes in the tag instead of replacing them.
import { h as create, fill, tooltip } from '../../../examples/studio/dom.js'
export { fill, tooltip }
export function h(spec, attrs, ...children) {
  if (attrs && typeof attrs === 'object' && typeof attrs.class === 'string') attrs = { ...attrs, class: [...spec.split('.').slice(1), attrs.class].filter(Boolean).join(' ') }
  return create(spec, attrs, ...children)
}
