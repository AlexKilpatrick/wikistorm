#!/usr/bin/env node
const fs = require('fs')
const path = require('path')

function parseMinVersion(range) {
  // support formats like ">=16.8.0"
  const m = String(range).match(/>=\s*(\d+)\.(\d+)\.(\d+)/)
  if (!m) return null
  return { major: +m[1], minor: +m[2], patch: +m[3] }
}

try {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'))
  const range = pkg.engines && pkg.engines.node
  const req = parseMinVersion(range)
  if (!req) process.exit(0)

  const ver = process.version.replace(/^v/, '').split('.').map(n => parseInt(n, 10))
  const have = { major: ver[0] || 0, minor: ver[1] || 0, patch: ver[2] || 0 }

  const tooOld = (have.major < req.major) || (have.major === req.major && have.minor < req.minor)
  if (tooOld) {
    console.error(`\nERROR: Node ${range} is required, but you have ${process.version}.\n`)
    console.error('Quick fixes:')
    console.error('  - Use nvm: `nvm install --lts && nvm use --lts`')
    console.error('  - Or install Node >= ' + req.major + '.' + req.minor + '.x')
    console.error('\nSee README.md for more details.')
    process.exit(1)
  }
  // OK
  process.exit(0)
} catch (err) {
  // if anything goes wrong, don't block the dev flow
  process.exit(0)
}
