import { codeforcesAdapter } from './codeforces';
import { genericAdapter } from './generic';
import { kalviumAdapter } from './kalvium';
import { leetcodeAdapter } from './leetcode';
import type { Adapter } from './types';

const SITE_ADAPTERS: Adapter[] = [kalviumAdapter, leetcodeAdapter, codeforcesAdapter];

export function pickAdapter(url: URL): Adapter {
  return SITE_ADAPTERS.find((a) => a.matches(url)) ?? genericAdapter;
}
