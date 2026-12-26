import { describe, expect, it } from 'vitest'
import { facebookLinkProblem, messengerUrl, pageLink } from '@/lib/supplier/messenger-url'

// The same cases as tests/Unit/FacebookMessengerUrlTest.php: the form and the server must agree.
describe('messengerUrl', () => {
  it.each([
    ['https://www.facebook.com/SampleCatering', 'https://m.me/SampleCatering'],
    ['https://facebook.com/sample.catering/photos', 'https://m.me/sample.catering'],
    ['https://www.facebook.com/people/Sample-Catering/100012345678/', 'https://m.me/100012345678'],
    ['https://www.facebook.com/people/Sample-Catering/', null],
    ['https://m.facebook.com/profile.php?mibextid=abc&id=100012345678&sk=about', 'https://m.me/100012345678'],
    ['https://www.facebook.com/profile.php', null],
    ['https://www.facebook.com/profile.php?id=1', null],
    ['https://www.facebook.com/profile.php?id=100012345678/evil', null],
    ['https://www.facebook.com/100012345678', 'https://m.me/100012345678'],
    ['https://www.facebook.com/09171234567', null],
    ['https://www.facebook.com/groups/602500000000000/user/100012345678/', null],
    ['https://www.facebook.com/groups/sampleevents', null],
    ['https://www.facebook.com/photo.php?fbid=1', null],
    ['https://example.com/samplecatering', null],
    ['not a link', null],
  ])('%s', (url, expected) => expect(messengerUrl(url)).toBe(expected))
})

describe('pageLink', () => {
  it.each(['@sample.catering', 'm.me/sample.catering', 'https://m.me/sample.catering/'])('reads %s as a Page', (typed) => expect(pageLink(typed)).toBe('https://www.facebook.com/sample.catering'))
  it.each(['', 'facebook.com/sample', 'https://www.facebook.com/share/abc/', 'sample.com'])('leaves "%s" alone', (typed) => expect(pageLink(typed)).toBe(typed))
})

it('tells a share link from other links that do not work', () => {
  expect(facebookLinkProblem('https://www.facebook.com/share/1AbC/?mibextid=x')).toMatch(/^This is a share link/)
  expect(facebookLinkProblem('https://www.facebook.com/photo.php?fbid=1')).toMatch(/^Use the link of your Facebook Page or profile/)
})
