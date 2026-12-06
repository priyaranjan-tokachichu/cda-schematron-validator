'use strict';

const { SaxesParser } = require('saxes');
const { DOMParser } = require('@xmldom/xmldom');

// xmldom can repair malformed input and only print a warning. Check the source
// before building the DOM so recovered documents cannot look like a clean pass.
module.exports = function parseXml(xml, label) {
    try {
        const parser = new SaxesParser({ xmlns: true });
        parser.on('doctype', () => { throw new Error('DOCTYPE declarations are not supported'); });
        parser.write(xml).close();
        const fail = (message) => { throw new Error(message); };
        return new DOMParser({ locator: {}, errorHandler: { warning: fail, error: fail, fatalError: fail } })
            .parseFromString(xml, 'application/xml');
    } catch (cause) {
        throw new SyntaxError('Invalid ' + label + ': ' + cause.message, { cause });
    }
};
