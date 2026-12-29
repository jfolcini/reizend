/** The check behind german-*.test.tsx has to find what it is there for. */
import { describe, expect, it } from 'vitest'

import { complaints } from './helpers/german-visible.ts'

const de = (text: string): string => `<span lang="de">${text}</span>`
const gloss = (text: string): string => `<span class="gl" lang="de">\u00a0${text}</span>`

describe('the check for German that is missing', () => {
  it('names the word, its sentence and the place', () => {
    expect(
      complaints('<section data-scope="" id="s"><p class="a">Take the first trick.</p></section>'),
    ).toEqual(['trick (der Stich) in “Take the first [trick].”, p.a of section#s'])
  })

  it('is content with the German anywhere in the same scope, in any form', () => {
    expect(complaints(`<div data-scope=""><p>Two tricks.</p><p>${de('Stich')}</p></div>`)).toEqual(
      [],
    )
    expect(
      complaints(`<div data-scope=""><p>He leads it.</p>${de('Er spielt ein Ass aus.')}</div>`),
    ).toEqual([])
  })

  it('is not content with the German of another scope', () => {
    const page = `<div data-scope=""><p>A trick.</p></div><div data-scope="">${de('Stich')}</div>`
    expect(complaints(page)).toHaveLength(1)
  })

  it('reads a sentence as a whole, bold words and cards included', () => {
    const cards = '<svg aria-label="spades"></svg>10 trumps <b>it</b>.'
    expect(complaints(`<p data-scope="">Then ${cards}</p>`)).toEqual([
      'to trump (stechen) in “Then ♠10 [trumps] it.”, p of p',
    ])
  })

  it('keeps the items of a list apart', () => {
    // Read as one sentence, "two leads" would be two cards; here the second item is about what somebody does.
    const items = ['The first two', 'Leads']
      .map((x) => `<a href="#x"><span>${x}</span></a>`)
      .join('')
    expect(complaints(`<nav>${items}</nav>`)).toEqual([
      'to lead (ausspielen) in “[Leads]”, nav of #root',
    ])
  })

  it('leaves alone what is not for reading, and what has no German on purpose', () => {
    expect(complaints('<p data-plain="">A trick.</p><p aria-hidden="true">A trick.</p>')).toEqual(
      [],
    )
  })

  it('wants the German of a label inside the label', () => {
    const scope = (label: string): string =>
      `<div data-scope=""><p>${de('Stich')}</p>${label}</div>`
    expect(complaints(scope('<button type="button">Next trick</button>'))).toEqual([
      'label “Next trick” lacks der Stich, button',
    ])
    expect(
      complaints(scope(`<button type="button">Next trick ${de('Nächster Stich')}</button>`)),
    ).toEqual([])
    expect(complaints(scope('<p class="cap">The trick</p>'))).toHaveLength(1)
    expect(complaints(scope('<p class="cap">What the last trick was about</p>'))).toEqual([])
  })

  it('wants a second language on every button, except where both share the word', () => {
    expect(complaints('<button type="button">This one</button>')).toEqual([
      'button “This one” is English only, button',
    ])
    expect(complaints('<a class="btn" href="#x">Go on</a>')).toHaveLength(1)
    expect(
      complaints('<button type="button">Grand</button><button type="button">18</button>'),
    ).toEqual([])
    expect(complaints('<button type="button" class="opt">This one</button>')).toEqual([])
  })

  it('does not take the German of a gloss for that of the label it stands in', () => {
    expect(complaints(`<p data-scope="" class="cap">The trick ${gloss('Stich')}</p>`)).toEqual([
      'label “The trick” lacks der Stich, p.cap',
    ])
  })

  it('asks for nothing where the sentence has no room for it', () => {
    expect(complaints('<p data-scope="">He leads ♣J, and the next one leads.</p>')).toHaveLength(1)
    expect(complaints('<p data-scope="">He leads ♣J.</p>')).toEqual([])
  })

  it('does not make anybody open what is folded away', () => {
    const page = (text: string, more: string): string =>
      `<div data-scope=""><p>${text}</p><details><p>${more}</p></details></div>`
    expect(complaints(page('A trick.', `A trick ${gloss('Stich')}.`))).toEqual([
      'trick (der Stich) in “A [trick].”, p of div',
    ])
    expect(complaints(page(`A trick ${gloss('Stich')}.`, 'A trick.'))).toEqual([])
  })

  it('knows how far a word reaches in a lesson', () => {
    const trick = `<p>A trick ${gloss('Stich')}.</p>`
    const page = `<div data-scope="">${trick}<div data-scope=""><p>One trick.</p></div></div><div data-scope=""><p>Two tricks.</p></div>`
    expect(complaints(page)).toHaveLength(2)
    expect(complaints(page, () => 'section')).toHaveLength(1)
    expect(complaints(page, () => 'page')).toEqual([])
  })
})

describe('the check for German that is in the way', () => {
  it('names what is said once more, unless it is out of reach', () => {
    const page = `<div data-scope=""><p>A trick ${gloss('Stich')}.</p></div><div data-scope=""><p>Two tricks ${gloss('Stiche')}.</p></div>`
    expect(complaints(page)).toEqual([])
    expect(complaints(page, () => 'page')).toEqual(['Stiche once more in div'])
  })

  it('counts what a label has said, but not what stands outside of all scopes', () => {
    const label = '<span class="duo-de" lang="de">Stich</span>'
    const trick = `<p>A trick ${gloss('Stich')}.</p>`
    expect(complaints(`<div data-scope="">${label}${trick}</div>`)).toEqual([
      'Stich once more in div',
    ])
    expect(complaints(`<nav>${label}</nav><div data-scope="">${trick}</div>`)).toEqual([])
  })

  it('names a label that is the same in both languages', () => {
    const label = (en: string, german: string): string =>
      `<p><span class="duo"><span>${en}</span> <span class="duo-de" lang="de">${german}</span></span></p>`
    expect(complaints(label('Grand', 'Grand'))).toEqual(['“Grand” stands there twice'])
    expect(complaints(label('Kontra and Re', 'Kontra und Re'))).toHaveLength(1)
    expect(complaints(label('Partner', 'Partnerin'))).toEqual([])
  })

  it('names German in the middle of a phrase, whatever markup is around it', () => {
    const line = (text: string): string[] => complaints(`<p data-scope="">${text}</p>`)
    expect(line(`You <b>lead ${gloss('ausspielen')}</b> the ace ${gloss('Ass')}.`)).toEqual([
      'ausspielen stands before “the ace .”',
    ])
    expect(line(`The ace ${gloss('Ass')} of it`)).toEqual(['Ass stands before “of it”'])
    expect(line(`You <b>lead ${gloss('ausspielen')}</b>, if you can.`)).toEqual([])
    expect(line(`You lead ${gloss('ausspielen')} if you can.`)).toEqual([])
    expect(line(`The ace ${gloss('Ass')} is yours.`)).toEqual([])
  })
})
