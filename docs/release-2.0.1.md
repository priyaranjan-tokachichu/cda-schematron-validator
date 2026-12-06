# 2.0.1 patch release

The legacy JavaScript APIs now reject malformed XML instead of repairing it and returning an apparent pass. In 2.0.0, `<root><item ok="yes"></root>` could produce a console warning while `validate()` and `validateAsync()` returned zero errors, warnings and ignored checks.

## Corrected behavior

- `validate()` throws a `SyntaxError` for malformed document or Schematron XML. `validateAsync()`, `validateFileListAsync()` and `validateFileObjectAsync()` reject their Promises.
- Document XML is checked even when a parsed Schematron map is supplied. Malformed Schematron is not cached.
- Malformed external vocabulary XML produces an ignored check with an explicit parsing error rather than a result based on a repaired resource. Review `ignoredCount` when using the partial legacy interpreter.
- DTD declarations are unsupported and rejected in legacy document, Schematron and external-resource XML. Predefined XML entities and character references remain supported.
- Well-formed inputs retain the existing result shape, synchronous/Promise contracts, namespace handling and finding locations. The modern service validation pipeline is unchanged; its version metadata is updated to 2.0.1.

## Upgrade

Use Node 22.12.0 or newer:

```sh
npm install cda-schematron-validator@latest
npm ls cda-schematron-validator
```

Handle thrown/rejected parsing errors in legacy integrations. Callers supplying `parseSchematron()` with a DOM must ensure their own parser rejected malformed source; a repaired DOM cannot preserve evidence of every original syntax error.

The modern engine remains a separate container, tagged `ghcr.io/priyaranjan-tokachichu/cda-schematron-validator:v2.0.1`. [Terminology installation](terminology.md), coverage limits and the [version 1 migration guide](legacy-api.md#upgrade-from-version-1) still apply.
