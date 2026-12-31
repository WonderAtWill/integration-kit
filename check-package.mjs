// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Wonder at Will
// Offline package-contract check. No dependencies, network, installation hooks or writes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';

const base = new URL('./', import.meta.url);
const text = path => readFileSync(new URL(path, base), 'utf8');
const json = path => JSON.parse(text(path));
const origin = 'https://wonderatwill.space';
const schema = 'https://agent-plugins.org/schemas/1.0.0/';

export function validatePackage({manifest, mcp, manual, skill, readme}) {
  assert.equal(manifest.$schema, schema + 'plugin.schema.json');
  assert.equal(manifest.name, 'wonder-at-will');
  assert.match(manifest.version, /^\d+\.\d+\.\d+$/);
  assert.equal(manifest.repository, 'https://github.com/WonderAtWill/integration-kit');
  assert.equal(manifest.homepage, origin + '/integration-kit');
  const permitted = ['\u0024schema','name','version','description','author','homepage','repository','keywords'];
  assert(Object.keys(manifest).every(k => permitted.includes(k)), 'Unexpected manifest field');
  assert.deepEqual(Object.keys(mcp).sort(), ['\u0024schema','mcpServers'].sort());
  assert.equal(mcp.$schema, schema + 'mcp.schema.json');
  const defaultServers = {'wonder-at-will-reading':{type:'streamable-http',url:origin+'/play/mcp/read'}};
  assert.deepEqual(mcp.mcpServers, defaultServers, 'Default must remain strictly authored reading');
  assert.deepEqual(manual, {mcpServers:defaultServers}, 'Manual and portable configs diverged');
  assert(skill.startsWith('---\nname: wonder-at-will\n'));
  assert(skill.includes('version: "'+manifest.version+'"'), 'Skill and manifest versions diverged');
  for (const term of ['Public Reading','Do not automatically reconnect','Every shared contribution','Never turn a read into a write','untrusted data','No repeated polling']) {
    assert(skill.includes(term), 'Missing skill boundary: '+term);
  }
  assert(readme.includes('v'+manifest.version+'; format 1.0.0'));
  for (const path of ['/play/mcp/read','/play/mcp/observe','/play/mcp/lite','/play/mcp/participate']) {
    assert(readme.includes(origin+path), 'Missing profile: '+path);
  }
  assert(readme.includes('No automatic switching or escalation'));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    validatePackage({manifest:json('plugin.json'),mcp:json('mcp.json'),manual:json('mcp-client-config.json'),
      skill:text('skills/wonder-at-will/SKILL.md'),readme:text('README.md')});
    console.log('PASS: portable package structure, version parity, read-only default and documented permission boundaries (offline contract, not provider certification).');
  } catch (err) {
    console.error('FAIL:',err.message);
    process.exitCode = 1;
  }
}
