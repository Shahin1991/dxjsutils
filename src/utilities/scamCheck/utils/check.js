import { findLinks } from './links';
import { findPhrases } from './phrases';
import { linkWarnings } from './warnings';

// Reads a pasted link or message and reports which website each link points to and what looks wrong.
// It only ever lists warning signs: finding none does not mean a link is safe.
export function checkMessage(message) {
  const { links, rest } = findLinks(message);
  return {
    links: links.map((link) => ({ ...link, warnings: linkWarnings(link) })),
    phrases: findPhrases(rest),
  };
}
