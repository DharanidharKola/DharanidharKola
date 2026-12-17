import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const config = JSON.parse(await readFile(resolve(here, 'config.json'), 'utf8'));
const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN is not set; skipping GitHub data fetch. Rendering will use clearly labelled sample data.');
  process.exit(0);
}

const endpoint = 'https://api.github.com/graphql';
async function graphql(query, variables = {}) {
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables })
  });
  if (!response.ok) throw new Error(`GitHub GraphQL request failed: ${response.status} ${response.statusText}`);
  const body = await response.json();
  if (body.errors?.length) throw new Error(body.errors.map(e => e.message).join('; '));
  return body.data;
}

const profileQuery = `query($login:String!, $from:DateTime!, $to:DateTime!) {
  user(login:$login) {
    name login url avatarUrl followers { totalCount }
    contributionsCollection(from:$from,to:$to,includePrivateContributions:true) {
      totalCommitContributions totalPullRequestContributions totalIssueContributions
      contributionCalendar { totalContributions weeks { contributionDays { date contributionCount color } } }
    }
    repositories(ownerAffiliations:OWNER, first:100, privacy:PUBLIC, orderBy:{field:UPDATED_AT,direction:DESC}) {
      totalCount nodes { name url stargazerCount primaryLanguage { name color } languages(first:10, orderBy:{field:SIZE,direction:DESC}) { edges { size node { name color } } } defaultBranchRef { target { ... on Commit { history(first:8) { nodes { oid messageHeadline committedDate url } } } } } }
    }
  }
}`;
const now = new Date();
const from = new Date(now); from.setUTCFullYear(now.getUTCFullYear() - 1); from.setUTCHours(0,0,0,0);
const to = new Date(now); to.setUTCHours(23,59,59,999);
const data = await graphql(profileQuery, { login: config.githubUsername, from: from.toISOString(), to: to.toISOString() });
if (!data.user) throw new Error(`GitHub user ${config.githubUsername} was not found.`);
const u = data.user;
const repos = u.repositories.nodes;
const stars = repos.reduce((sum, repo) => sum + repo.stargazerCount, 0);
const languages = new Map();
for (const repo of repos) for (const edge of repo.languages.edges) languages.set(edge.node.name, (languages.get(edge.node.name) || 0) + edge.size);
const languageTotal = [...languages.values()].reduce((a,b) => a+b, 0);

const languageColors = {
  "Python": "#3572A5",
  "JavaScript": "#F1E05A",
  "TypeScript": "#3178C6",
  "Jupyter Notebook": "#DA5B0B",
  "HTML": "#E34C26",
  "CSS": "#563D7C",
  "Java": "#B07219",
  "C": "#555555",
  "C++": "#F34B7D",
  "C#": "#178600",
  "Go": "#00ADD8",
  "Shell": "#89E051",
  "PHP": "#4F5D95",
  "Ruby": "#701516"
};

const languageBreakdown = [...languages.entries()]
  .map(([name, size]) => ({
    name,
    size,
    percent: languageTotal ? (size / languageTotal) * 100 : 0,
    color: languageColors[name] || "#8B5CF6"
  }))
  .sort((a, b) => b.size - a.size);
const commits = repos.flatMap(r => (r.defaultBranchRef?.target?.history?.nodes || []).map(c => ({ ...c, repository: r.name }))).sort((a,b) => b.committedDate.localeCompare(a.committedDate)).slice(0,20);
const result = {
  fetchedAt: new Date().toISOString(),
  profile: { login: u.login, name: u.name, avatarUrl: u.avatarUrl, followers: u.followers.totalCount },
  contributions: u.contributionsCollection.contributionCalendar,
  counts: {
    commits: u.contributionsCollection.totalCommitContributions,
    pullRequests: u.contributionsCollection.totalPullRequestContributions,
    issues: u.contributionsCollection.totalIssueContributions,
    stars,
    repositories: u.repositories.totalCount,
    followers: u.followers.totalCount
  },
  languages: languageBreakdown,
  repositories: repos.map(r => ({ name: r.name, url: r.url, stars: r.stargazerCount, language: r.primaryLanguage?.name || 'Other' })),
  recentCommits: commits
};
const out = resolve(here, 'data/github.json');
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(result, null, 2));
console.log(`Saved public GitHub data to ${out}`);
