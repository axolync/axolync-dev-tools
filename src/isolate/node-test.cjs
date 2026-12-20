'use strict';

const { after, afterEach, beforeEach } = require('node:test');
const { isolateEachTest } = require('../isolate.cjs');

isolateEachTest({ beforeEach, afterEach, afterAll: after });
