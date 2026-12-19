'use strict';

const { isolateEachTest } = require('../isolate.cjs');

/* global afterAll, afterEach, beforeEach */
isolateEachTest({ beforeEach, afterEach, afterAll });
