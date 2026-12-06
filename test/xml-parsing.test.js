'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { DOMParser } = require('@xmldom/xmldom');
const validator = require('../validator');

const sch = '<schema xmlns="http://purl.oclc.org/dsdl/schematron"><phase id="errors"><active pattern="p"/></phase><pattern id="p"><rule id="r" context="item"><assert id="a" test="@ok=\'yes\'">SHALL be yes</assert></rule></pattern></schema>';
const good = '<root><item ok="yes"/></root>';
const malformed = [
    '<root><item ok="yes"></root>',
    '<root>',
    '<root/><other/>',
    '<root/>trailing text',
    'leading text<root/>',
    '<root><item ok=yes/></root>',
    '<root a="1" a="2"/>',
    '<root>&unknown;</root>',
    '<root>&#0;</root>',
    '<root>\u0000</root>',
    '<root><!-- invalid -- comment --></root>',
    '<root><![CDATA[unfinished</root>',
    '<prefix:root/>',
    '<!DOCTYPE root [<!ENTITY local "yes">]><root>&local;</root>',
    '<!DOCTYPE root SYSTEM "file:///nonexistent.dtd"><root/>'
];

for (const [index, xml] of malformed.entries()) {
    test('legacy sync rejects malformed/unsupported XML case ' + index, () => {
        assert.throws(() => validator.validate(xml, sch), { name: 'SyntaxError', message: /Invalid XML document:/ });
    });
    test('legacy async rejects malformed/unsupported XML case ' + index, async () => {
        await assert.rejects(validator.validateAsync(xml, sch), { name: 'SyntaxError', message: /Invalid XML document:/ });
    });
}

test('both batch APIs reject rather than returning an apparent pass', async () => {
    await assert.rejects(validator.validateFileListAsync([good, malformed[0]], sch), /Invalid XML document:/);
    await assert.rejects(validator.validateFileObjectAsync({ good, bad: malformed[0] }, sch), /Invalid XML document:/);
    assert.equal((await validator.validateAsync(good, sch)).errorCount, 0);
});

test('preparsed Schematron does not bypass document checks', () => {
    const parsedSchematronMap = validator.parseSchematron(new DOMParser().parseFromString(sch, 'application/xml'));
    assert.throws(() => validator.validate(malformed[0], null, { parsedSchematronMap }), /Invalid XML document:/);
});

test('malformed Schematron is rejected and never cached as a usable map', async () => {
    const broken = sch.replace('</schema>', '');
    for (let i = 0; i < 2; i++) {
        assert.throws(() => validator.validate(good, broken), /Invalid Schematron XML:/);
        await assert.rejects(validator.validateAsync(good, broken), /Invalid Schematron XML:/);
    }
    assert.equal(validator.validate(good, sch).errorCount, 0);
});

test('file input is checked before validation', (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cda-xml-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const file = path.join(dir, 'document.xml');
    fs.writeFileSync(file, malformed[0]);
    assert.throws(() => validator.validate(file, sch), /Invalid XML document:/);
    fs.writeFileSync(file, good);
    assert.equal(validator.validate(file, sch).errorCount, 0);
});

test('malformed external resources are reported as ignored checks, never cached as valid XML', async (t) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cda-resource-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    const file = path.join(dir, 'voc.xml');
    const rules = sch.replace("@ok='yes'", "true() and @ok=document('voc.xml')/v:values/v:value/@code");
    fs.writeFileSync(file, '<values xmlns="urn:v"><value code="yes"></values>');
    const options = { resourceDir: dir };
    for (const result of [validator.validate(good, rules, options), await validator.validateAsync(good, rules, options)]) {
        assert.equal(result.ignoredCount, 1);
        assert.match(result.ignored[0].errorMessage, /Invalid external resource XML:/);
    }
    fs.writeFileSync(file, '<values xmlns="urn:v"><value code="yes"/></values>');
    assert.equal(validator.validate(good, rules, options).ignoredCount, 0);
    assert.equal((await validator.validateAsync(good, rules, options)).errorCount, 0);
});

test('well-formed XML retains namespaces, entities, comments, CDATA and locations', async () => {
    const xml = '\ufeff<?xml version="1.0"?><root xmlns:c="urn:test"><!--ok--><c:extra><![CDATA[<text>]]></c:extra>\n<item ok="&#121;es"/></root>';
    assert.equal(validator.validate(xml, sch).errorCount, 0);
    assert.equal((await validator.validateAsync(xml, sch)).errorCount, 0);
    const bad = xml.replace('&#121;es', 'no');
    const result = validator.validate(bad, sch);
    assert.equal(result.errorCount, 1);
    assert.equal(result.errors[0].line, 2);
});
