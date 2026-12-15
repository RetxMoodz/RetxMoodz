import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const CONFIG_PATH = path.join(__dirname, 'config.json');
const DATA_DIR = path.join(__dirname, 'data');
const OUTPUT_PATH = path.join(DATA_DIR, 'github.json');

const QUERY = `
query($login: String!) {
  user(login: $login) {
    login
    name
    followers {
      totalCount
    }
    repositories(first: 100, ownerAffiliations: OWNER, privacy: PUBLIC, isFork: false) {
      totalCount
      nodes {
        name
        stargazerCount
        languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
          edges {
            size
            node {
              name
              color
            }
          }
        }
      }
    }
    contributionsCollection {
      totalCommitContributions
      restrictedContributionsCount
      totalPullRequestContributions
      totalIssueContributions
      totalRepositoryContributions
      contributionCalendar {
        totalContributions
        weeks {
          contributionDays {
            contributionCount
            date
          }
        }
      }
    }
  }
}
`;

function computeStreaks(weeks) {
  const days = [];
  for (const w of weeks || []) {
    for (const d of w.contributionDays || []) {
      days.push({ date: d.date, count: d.contributionCount });
    }
  }
  days.sort((a, b) => a.date.localeCompare(b.date));

  let longest = { length: 0, start: null, end: null, dates: [] };
  let run = [];

  for (const d of days) {
    if (d.count > 0) {
      run.push(d.date);
      if (run.length > longest.length) {
        longest = {
          length: run.length,
          start: run[0],
          end: run[run.length - 1],
          dates: [...run],
        };
      }
    } else {
      run = [];
    }
  }

  // Current streak: count backwards from today (or yesterday if today is 0)
  let current = { length: 0, start: null, end: null };
  if (days.length > 0) {
    let idx = days.length - 1;
    if (days[idx].count === 0 && idx > 0 && days[idx - 1].count > 0) {
      idx -= 1;
    }
    const curRun = [];
    while (idx >= 0 && days[idx].count > 0) {
      curRun.unshift(days[idx].date);
      idx -= 1;
    }
    if (curRun.length > 0) {
      current = {
        length: curRun.length,
        start: curRun[0],
        end: curRun[curRun.length - 1],
      };
    }
  }

  return {
    totalDays: days.length,
    rangeStart: days[0]?.date ?? null,
    rangeEnd: days[days.length - 1]?.date ?? null,
    currentStreak: current,
    longestStreak: longest,
  };
}

function aggregateLanguages(repos, username) {
  const map = new Map();
  const profileName = username.toLowerCase();
  for (const repo of repos || []) {
    if (repo.name.toLowerCase() === profileName) continue;
    for (const edge of repo.languages?.edges || []) {
      const name = edge.node.name;
      const prev = map.get(name) || { name, color: edge.node.color || '#E1141A', size: 0 };
      prev.size += edge.size;
      map.set(name, prev);
    }
  }
  const total = Array.from(map.values()).reduce((sum, l) => sum + l.size, 0);
  if (total === 0) return [];
  return Array.from(map.values())
    .sort((a, b) => b.size - a.size)
    .map((l) => ({
      name: l.name,
      color: l.color,
      size: l.size,
      percent: (l.size / total) * 100,
    }));
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log('GITHUB_TOKEN is not set. Skipping live fetch; render.mjs will fall back to sample data where needed.');
    process.exit(0);
  }

  const config = JSON.parse(await fs.readFile(CONFIG_PATH, 'utf8'));
  const username = config.username;
  if (!username) {
    throw new Error('profile/config.json is missing "username".');
  }

  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': `${username}-profile-cards`,
    },
    body: JSON.stringify({ query: QUERY, variables: { login: username } }),
  });

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`GitHub GraphQL HTTP ${res.status}: ${body}`);
  }

  const json = await res.json();
  if (json.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(json.errors)}`);
  }

  const user = json.data?.user;
  if (!user) {
    throw new Error(`GitHub user "${username}" not found.`);
  }

  const cc = user.contributionsCollection;
  const repoNodes = user.repositories?.nodes || [];
  const stars = repoNodes.reduce((sum, r) => sum + (r.stargazerCount || 0), 0);
  const weeks = cc.contributionCalendar?.weeks || [];
  const streaks = computeStreaks(weeks);
  const languages = aggregateLanguages(repoNodes, username);

  const payload = {
    fetchedAt: new Date().toISOString(),
    username: user.login,
    followers: user.followers?.totalCount ?? 0,
    stats: {
      commits: (cc.totalCommitContributions || 0) + (cc.restrictedContributionsCount || 0),
      prs: cc.totalPullRequestContributions || 0,
      issues: cc.totalIssueContributions || 0,
      stars,
      repos: user.repositories?.totalCount ?? 0,
    },
    languages,
    calendar: {
      totalContributions: cc.contributionCalendar?.totalContributions ?? 0,
      weeks,
      ...streaks,
    },
  };

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(OUTPUT_PATH, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  console.log(`Saved GitHub data for @${user.login} -> ${path.relative(ROOT, OUTPUT_PATH)}`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
