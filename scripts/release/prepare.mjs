import { execFileSync } from 'node:child_process';
import { realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { inventoryQueries, planDigest, planMigration } from './migration.mjs';

const repository = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const options = {
  project: { type: 'string' }, emulator: { type: 'string' }, 'review-file': { type: 'string' },
  'check-admins': { type: 'boolean' }, 'admins-only': { type: 'boolean' }, apply: { type: 'boolean' }, expect: { type: 'string' },
  backup: { type: 'string' },
};

async function accessToken() {
  const localModule = process.env.MUSIQUE_GOOGLE_AUTH_MODULE;
  if (localModule) {
    const { GoogleAuth } = await import(pathToFileURL(localModule).href);
    const auth = await new GoogleAuth({ scopes: ['https://www.googleapis.com/auth/cloud-platform'] }).getClient();
    return (await auth.getAccessToken()).token;
  }
  return execFileSync('gcloud', ['auth', 'application-default', 'print-access-token'], {
    encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'],
  }).trim();
}

async function request(url, token, body, operation, quotaProject) {
  let response;
  try {
    response = await fetch(url, {
      method: body === undefined ? 'GET' : 'POST',
      headers: {
        Authorization: `Bearer ${token}`, 'Content-Type': 'application/json',
        ...(quotaProject && { 'x-goog-user-project': quotaProject }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(30000),
    });
  } catch {
    throw new Error(`${operation}: connection failed`);
  }
  if (!response.ok) throw new Error(`${operation}: HTTP ${response.status}`);
  try { return await response.json(); }
  catch { throw new Error(`${operation}: unexpected response format`); }
}

async function inventory(root, token) {
  const documents = [];
  let readTime;
  for (const [collectionId, paths, allDescendants] of inventoryQueries) {
    let cursor;
    do {
      const structuredQuery = {
        from: [{ collectionId, ...(allDescendants && { allDescendants }) }],
        select: { fields: paths.map(fieldPath => ({ fieldPath })) },
        orderBy: [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }],
        limit: 200,
        ...(cursor && { startAt: { values: [{ referenceValue: cursor }], before: false } }),
      };
      const page = await request(`${root}:runQuery`, token, { structuredQuery, ...(readTime && { readTime }) }, collectionId);
      const rows = page.flatMap(row => row.document ? [row.document] : []);
      if (rows.length) documents.push(...rows);
      readTime ??= page.at(-1)?.readTime;
      cursor = rows.length === structuredQuery.limit ? rows.at(-1).name : undefined;
    } while (cursor);
  }
  const ids = documents.filter(doc => /\/documents\/users\/[^/]+$/.test(doc.name) && doc.fields?.email)
    .map(doc => `${doc.name}/private/contact`);
  const contacts = new Map();
  for (let index = 0; index < ids.length; index += 100) {
    const rows = await request(`${root}:batchGet`, token, {
      documents: ids.slice(index, index + 100), mask: { fieldPaths: ['email'] }, ...(readTime && { readTime }),
    }, 'private-contact');
    for (const { found } of rows) if (found) contacts.set(found.name, found);
  }
  return { documents, contacts, readTime };
}

async function verifyAdmins(project, token) {
  const rulesBase = 'https://firebaserules.googleapis.com/v1';
  const release = await request(`${rulesBase}/projects/${project}/releases/cloud.firestore`, token, undefined, 'live rules release', project);
  const ruleset = await request(`${rulesBase}/${release.rulesetName}`, token, undefined, 'live rules roster', project);
  const rules = ruleset.source.files.map(file => file.content).join('\n');
  const roster = [...new Set([...rules.matchAll(/request\.auth\.token\.email\s*==\s*["']([^"']+)["']/g)]
    .map(match => match[1].toLowerCase()))];
  if (!roster.length || roster.length > 50) throw new Error('Could not identify a bounded legacy admin roster');
  const authProject = `https://identitytoolkit.googleapis.com/v1/projects/${project}`;
  const url = new URL(`${authProject}/accounts:lookup`);
  url.searchParams.set('fields', 'users(localId,email,displayName,providerUserInfo(displayName),emailVerified,disabled,customAttributes)');
  const result = await request(url, token, { email: roster }, 'admin account lookup', project);
  const root = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
  const documentRoot = `projects/${project}/databases/(default)/documents/users/`;
  const profiles = new Map();
  const accountsFound = result.users ?? [];
  if (accountsFound.length) {
    const rows = await request(`${root}:batchGet`, token, {
      documents: accountsFound.map(account => documentRoot + account.localId),
      mask: { fieldPaths: ['username'] },
    }, 'legacy admin profile lookup', project);
    for (const { found } of rows) {
      if (found) profiles.set(found.name, found.fields?.username?.stringValue);
    }
  }
  const hasClaim = account => {
    try { return JSON.parse(account?.customAttributes ?? '{}').admin === true; }
    catch { return false; }
  };
  const names = {
    Diego: /\bdiego/,
    Majo: /\b(?:majo|maria[ ._-]*jose)/,
    Luis: /\bluis/,
    Issaac: /\b(?:issaac|isaac|isac)\b/,
  };
  const normalizeName = value => (value ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const records = roster.map((email, index) => {
    const found = (result.users ?? []).find(account => account.email?.toLowerCase() === email);
    const labels = [found?.displayName, found?.email?.split('@')[0],
      profiles.get(documentRoot + found?.localId), ...(found?.providerUserInfo ?? []).map(provider => provider.displayName),
    ].map(normalizeName);
    const matches = Object.entries(names).filter(([, pattern]) => labels.some(label => pattern.test(label)));
    return { ruleEntry: index + 1, uid: found?.localId, approvedName: matches.length === 1 ? matches[0][0] : null,
      verified: found?.emailVerified === true,
      disabled: found?.disabled === true, adminClaim: hasClaim(found) };
  });
  const rosterUids = new Set(records.map(account => account.uid).filter(Boolean));
  const otherClaims = [];
  let pageToken;
  let accountsExamined = 0;
  do {
    const page = new URL(`${authProject}/accounts:batchGet`);
    page.searchParams.set('fields', 'nextPageToken,users(localId,disabled,customAttributes)');
    page.searchParams.set('maxResults', '100');
    if (pageToken) page.searchParams.set('nextPageToken', pageToken);
    const response = await request(page, token, undefined, 'admin claim inventory', project);
    const accounts = response.users ?? [];
    accountsExamined += accounts.length;
    otherClaims.push(...accounts.filter(account => !rosterUids.has(account.localId) && hasClaim(account))
      .map(account => ({ uid: account.localId, disabled: account.disabled === true })));
    pageToken = response.nextPageToken;
  } while (pageToken);
  const namesMatched = Object.keys(names).filter(name => records.filter(record => record.approvedName === name
    && record.uid && record.verified && !record.disabled).length === 1);
  return {
    summary: {
      namesMatched, unresolvedNames: Object.keys(names).filter(name => !namesMatched.includes(name)),
      legacyRuleEntries: roster.length, accountsFound: records.filter(entry => entry.uid).length,
      verifiedEmail: records.filter(entry => entry.verified).length, disabled: records.filter(entry => entry.disabled).length,
      adminClaim: records.filter(entry => entry.adminClaim).length,
      accountsExamined, otherAdminClaims: otherClaims.length,
      rulesRequireVerifiedEmail: rules.includes('request.auth.token.email_verified'),
    },
    records, otherClaims,
  };
}

function reviewLocation(file) {
  const requested = resolve(file);
  const path = join(realpathSync(dirname(requested)), basename(requested));
  const location = relative(realpathSync(repository), path);
  if (location !== '..' && !location.startsWith(`..${sep}`) && !isAbsolute(location)) {
    throw new Error('Use a private review file outside the repository');
  }
  return path;
}

async function main() {
  const { values: flags } = parseArgs({ options });
  const project = flags.project;
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project ?? '')) throw new Error('Set an explicit Firebase project ID');
  const emulator = flags.emulator;
  if (emulator && (!project.startsWith('demo-') || !/^127\.0\.0\.1:[1-9]\d{1,4}$/.test(emulator))) {
    throw new Error('Emulator runs require a demo project on IPv4 loopback');
  }
  if (!emulator && project.startsWith('demo-')) throw new Error('Demo projects require an emulator');
  if (flags.apply && !/^[0-9a-f]{64}$/.test(flags.expect ?? '')) throw new Error('Apply requires a matching dry-run digest');
  if (flags.apply && !emulator && (process.env.MUSIQUE_APPROVED_PROJECT !== project || !flags.backup?.startsWith('gs://'))) {
    throw new Error('Live apply requires explicit project approval and a verified backup reference');
  }
  const reviewFile = flags['review-file'] && reviewLocation(flags['review-file']);
  if (flags.apply && reviewFile) throw new Error('Generate the private review file in a separate dry-run');

  let token;
  try { token = emulator ? 'owner' : await accessToken(); }
  catch { throw new Error('Read-only Google credentials unavailable in this session'); }
  if (!token) throw new Error('Google access token unavailable');
  if (flags['admins-only']) {
    if (emulator || flags.apply) throw new Error('Admin verification uses live read-only metadata');
    const admins = await verifyAdmins(project, token);
    if (reviewFile) writeFileSync(reviewFile, JSON.stringify({
      adminAccounts: admins.records, otherAdminClaims: admins.otherClaims,
    }, null, 2), { flag: 'wx', mode: 0o600 });
    console.log(JSON.stringify(admins.summary, null, 2));
    return;
  }
  const origin = emulator ? `http://${emulator}` : 'https://firestore.googleapis.com';
  const root = `${origin}/v1/projects/${project}/databases/(default)/documents`;
  const source = await inventory(root, token);
  const plan = planMigration(source.documents, source.contacts);
  const digest = planDigest(plan);
  let admins;
  if (flags['check-admins']) {
    if (emulator) throw new Error('Live roster lookup is unavailable in emulator mode');
    try { admins = await verifyAdmins(project, token); }
    catch (error) { admins = { summary: { unavailable: error.message } }; }
  }
  if (reviewFile) writeFileSync(reviewFile, JSON.stringify({
    readTime: source.readTime, manual: plan.manual, adminAccounts: admins?.records, otherAdminClaims: admins?.otherClaims,
  }, null, 2), { flag: 'wx', mode: 0o600 });

  if (flags.apply) {
    if (digest !== flags.expect) throw new Error('The data changed since the approved dry-run');
    if (!emulator && plan.manual.length) throw new Error('Resolve manual cases and obtain a fresh inventory before live apply');
    for (let index = 0; index < plan.jobs.length; index += 100) {
      const writes = plan.jobs.slice(index, index + 100).flatMap(job => job.writes);
      await request(`${root}:commit`, token, { writes }, `migration batch after ${index} completed documents`);
    }
  }
  const reasons = {};
  for (const entry of plan.manual) for (const issue of entry.issues) reasons[issue.reason] = (reasons[issue.reason] ?? 0) + 1;
  console.log(JSON.stringify({
    mode: flags.apply ? 'apply' : 'read-only', snapshot: source.readTime, counts: plan.counts,
    plannedDocuments: plan.jobs.length, manualDocuments: plan.manual.length, reasons, digest, admins: admins?.summary,
  }, null, 2));
  if (admins?.summary.unavailable) process.exitCode = 2;
}

main().catch(error => {
  console.error(error.code ? `Preparation failed: ${error.code}` : error.message);
  process.exitCode = 1;
});
