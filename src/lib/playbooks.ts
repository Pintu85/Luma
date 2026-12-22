import type { OfferingNeed, Playbook, PlaybookPostType, PlaybookReelTemplate } from '@/types';

/**
 * The API owns the content playbooks (backend/Luma.Api/Integrations/Ai/Playbooks/playbooks.json).
 * This copy of the generic playbook is only used in the local demo workspace, when the API is offline.
 */
export const FALLBACK_PLAYBOOK: Playbook = {
  id: 'generic',
  name: 'General business',
  description: 'Works for any business type.',
  postTypes: [
    { id: 'spotlight', name: 'Product or service spotlight', description: 'Feature one thing you sell.', offering: 'optional' },
    { id: 'offer', name: 'Offer or promotion', description: 'Announce a deal or limited offer.', offering: 'optional' },
    { id: 'behind-the-scenes', name: 'Behind the scenes', description: 'Show the people and the work.', offering: 'none' },
    { id: 'tips', name: 'Helpful tips', description: 'Useful advice for your customers.', offering: 'none' },
    { id: 'customer-love', name: 'Customer love', description: 'Thank or feature customers.', offering: 'none' },
    { id: 'announcement', name: 'Announcement', description: 'News, events, new timings or openings.', offering: 'none' },
    { id: 'our-story', name: 'Our story', description: 'Why you started and what you stand for.', offering: 'none' },
  ],
  reelTemplates: [
    { id: 'showcase', name: 'Product or service showcase', description: 'Show your best offering.', beats: ['Hook: the offering at its best with a bold text', 'What it is', 'The key benefit in action', 'A standout detail', 'Call to action'] },
    { id: 'behind-the-scenes', name: 'Behind the scenes', description: 'How the work gets done.', beats: ['Hook: an intriguing work-in-progress shot', 'Getting started', 'The skilled part', 'The finished result', 'Call to action'] },
    { id: 'three-tips', name: '3 quick tips', description: 'Useful tips in under 30 seconds.', beats: ["Hook: '3 things you should know'", 'Tip 1', 'Tip 2', 'Tip 3', 'Follow or visit call to action'] },
    { id: 'day-in-the-life', name: 'Day in the life', description: 'A day running the business.', beats: ['Hook: opening up in the morning', 'Morning work', 'Serving customers', 'A proud moment', 'Closing shot and call to action'] },
  ],
};

export function findPostType(playbook: Playbook | undefined, id: string): PlaybookPostType | undefined {
  return id ? playbook?.postTypes.find((item) => item.id === id) : undefined;
}

export function findReelTemplate(playbook: Playbook | undefined, id: string): PlaybookReelTemplate | undefined {
  return id ? playbook?.reelTemplates.find((item) => item.id === id) : undefined;
}

/** A Reel template does not need a product, but any product makes it sharper. */
export function offeringNeedFor(postType: PlaybookPostType | undefined): OfferingNeed {
  return postType?.offering ?? 'optional';
}

export function offeringKey(source: string, id: string): string {
  return `${source}:${id}`;
}
