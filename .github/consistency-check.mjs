// Validates the builder's own consistency.
//
// The skill is a prompt, so CI cannot generate a resource and audit it. It can
// test the content, which is where this drifts:
//
//   1. A template stops being referenced by SKILL.md and quietly goes dead.
//   2. A "standalone by default" template reaches for an ox_lib global. That
//      happened in four places before v1.1.0, including a line that used
//      lib.print.warn to announce that no library was present. Generated code
//      would then reference a global the resource does not have.
//
// Run: node .github/consistency-check.mjs

import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const errors = [];
const read = (p) => readFileSync(p, 'utf8').replace(/\r\n/g, '\n');

const templates = readdirSync('templates').filter((f) => f.endsWith('.md'));
const skill = read('SKILL.md');

// ---------------------------------------------------------------------------
// 1. Every template is reachable, and every reference resolves.
// ---------------------------------------------------------------------------
for (const file of templates) {
    if (!skill.includes(`templates/${file}`)) {
        errors.push(`SKILL.md never references templates/${file} - the layer is unreachable`);
    }
}

for (const source of ['SKILL.md', ...templates.map((f) => join('templates', f))]) {
    for (const m of read(source).matchAll(/templates\/([a-z]+\.md)/g)) {
        if (!existsSync(join('templates', m[1]))) {
            errors.push(`${source} references templates/${m[1]} which does not exist`);
        }
    }
}

// ---------------------------------------------------------------------------
// 2. ox_lib globals must sit in a section that says so.
//
// Checked per section rather than per line: the templates legitimately show an
// ox_lib variant under a heading like "## On ox_lib: points helper", and the
// individual code lines inside it do not repeat the qualifier. What must not
// happen is an ox_lib global presented as the generic, standalone-safe rule.
// ---------------------------------------------------------------------------
const OX_GLOBAL = /(^|[^.\w])(lib|cache)\.[a-zA-Z]/;

for (const file of templates) {
    if (file === 'ox.md') continue; // entirely about ox_lib by definition

    const lines = read(join('templates', file)).split('\n');

    // Section = a heading and everything under it, up to the next heading.
    let sectionStart = 0;
    const sections = [];
    lines.forEach((line, i) => {
        if (/^#{1,6}\s/.test(line) && i > 0) {
            sections.push({ start: sectionStart, body: lines.slice(sectionStart, i) });
            sectionStart = i;
        }
    });
    sections.push({ start: sectionStart, body: lines.slice(sectionStart) });

    for (const section of sections) {
        const text = section.body.join('\n');
        if (/ox_lib/i.test(text)) continue; // the section declares its context

        section.body.forEach((line, offset) => {
            if (!OX_GLOBAL.test(line)) return;
            errors.push(
                `templates/${file}:${section.start + offset + 1} uses an ox_lib global ` +
                `(lib./cache.) in a section that never mentions ox_lib, so it reads as the ` +
                `standalone rule: ${line.trim()}`
            );
        });
    }
}

// ---------------------------------------------------------------------------
// 3. The security checklist must still claim parity with the audit, and say so
//    loudly enough that a reader knows to re-verify it.
// ---------------------------------------------------------------------------
const securityChecklist = read('templates/security.md');
if (!/fivem-security-audit/.test(securityChecklist)) {
    errors.push('templates/security.md no longer names fivem-security-audit - the parity claim is the point of the file');
}

// ---------------------------------------------------------------------------
// 4. Frontmatter argument list matches the documented argument-hint.
// ---------------------------------------------------------------------------
const hint = skill.match(/^argument-hint:\s*"([^"]+)"/m);
const args = skill.match(/^arguments:\s*\[([^\]]*)\]/m);
if (hint && args) {
    const hintCount = (hint[1].match(/\[/g) || []).length;
    const argCount = args[1].split(',').filter((s) => s.trim()).length;
    if (hintCount !== argCount) {
        errors.push(
            `SKILL.md: argument-hint shows ${hintCount} argument(s) but arguments: declares ${argCount}`
        );
    }
}

console.log(
    `checked ${templates.length} templates, ` +
    `${templates.filter((f) => f !== 'ox.md').length} scanned for unqualified ox_lib globals`
);

if (errors.length) {
    console.error('\nConsistency check failed:\n- ' + errors.join('\n- '));
    process.exit(1);
}
console.log('templates, SKILL.md and the security checklist are consistent');
