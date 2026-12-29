/** The few lines between our components and Vue. */
import { describe, expect, it } from 'vitest'
import { shallowRef } from 'vue'

import { Fragment, jsx } from '#ui/jsx-runtime'

import { component, type Slotted } from '../src/ui/component.ts'
import { shared } from '../src/ui/shared.ts'
import { renderToString } from './helpers/draw.ts'

const Box = (_props: object, { slots }: Slotted) => <div>{slots.default?.()}</div>

describe('JSX', () => {
  it.each([false, true, null, undefined])(
    'writes nothing for %s, also where it stands alone',
    (nothing) => {
      expect(renderToString(<p>{nothing}</p>)).toBe('<p></p>')
      expect(renderToString(<Box>{nothing}</Box>)).toBe('<div></div>')
      expect(renderToString(<>{nothing}</>)).toBe('')
    },
  )

  it('writes numbers, also zero', () => {
    expect(renderToString(<p>{0}</p>)).toBe('<p>0</p>')
  })

  it('hands on keys', () => {
    expect(jsx('p', { class: 'a' }, 'k')).toMatchObject({ key: 'k', props: { class: 'a' } })
    expect(jsx(Fragment, { children: 'text' }).children).toEqual(['text'])
  })
})

describe('component', () => {
  const Row = component(
    (props: { n: number }, { slots }: Slotted) =>
      () => (
        <p>
          {props.n} {slots.default?.()}
        </p>
      ),
    ['n'],
  )

  it('takes its props, and anything else goes to the element', () => {
    expect(renderToString(jsx(Row, { n: 3, class: 'wide', children: 'cards' }))).toBe(
      '<p class="wide">3 cards</p>',
    )
  })
})

describe('shared', () => {
  const Letters = shared('J')
  const Reader = () => <i>{Letters.use()}</i>
  const Later = component(() => {
    const letters = Letters.follow()
    return () => <b>{letters.value}</b>
  })

  it('holds the usual, until somebody around says something else', () => {
    expect(renderToString([<Reader key={1} />, <Later key={2} />])).toBe('<i>J</i><b>J</b>')
    expect(
      renderToString(
        <Letters.Share value="B">
          <Reader />
          <Later />
        </Letters.Share>,
      ),
    ).toBe('<i>B</i><b>B</b>')
  })

  it('is heard inside of whoever shares it in its setup', () => {
    const Sharer = component(() => {
      const now = shallowRef('D')
      Letters.share(() => now.value)
      return () => <Reader />
    })
    expect(renderToString(<Sharer />)).toBe('<i>D</i>')
  })
})

describe('the drawing of the tests', () => {
  it('throws what goes wrong while drawing, instead of leaving a hole', () => {
    const Broken = (): never => {
      throw new Error('no such card')
    }
    expect(() => renderToString(<Broken />)).toThrow('no such card')
  })
})
