---
title: "feat: Set Up Codeception 5 Testing for Craft A11y Checker Plugin"
type: feat
status: active
date: 2026-02-16
---

# Set Up Codeception 5 Testing for Craft A11y Checker Plugin

## Overview

Add Codeception 5 unit and functional testing to the `viget/craft-a11y-checker` plugin. This involves creating a test database, installing dependencies, configuring Codeception with Craft's test module, scaffolding the test directory structure, and writing smoke tests to verify the setup works.

The existing guide at `docs/plans/CODECEPTION_SETUP_PLAN.md` provides the foundation, but requires significant adaptation for this project's two-composer architecture (plugin at root, Craft app in `craft-install/`).

## Problem Statement / Motivation

The plugin has no tests. As the a11y checker moves toward V1, we need a working test harness to verify plugin behavior — especially the sidebar injection, controller actions, and axe-core integration. Codeception is Craft CMS's built-in testing framework and the best-supported option for plugin testing.

## Proposed Solution

Set up Codeception 5 with unit and functional test suites, a separate MariaDB test database managed by DDEV hooks, and smoke tests that verify both basic assertions and Craft fixture loading.

## Technical Considerations

### Two-Composer Architecture

This project has two `composer.json` files:
- **Root** — plugin package, where `ddev composer` operates (`composer_root: "."`)
- **`craft-install/`** — Craft CMS app, where the plugin is installed via path repository symlink

Test dependencies (codeception) go in the **root** `composer.json`. But the test bootstrap must load **both** autoloaders:
1. `craft-install/vendor/autoload.php` — for Craft CMS, Yii2, and all Craft dependencies
2. Root `vendor/autoload.php` — for Codeception, test fixtures, and test support classes

`CRAFT_VENDOR_PATH` and `CRAFT_BASE_PATH` must point to `craft-install/` paths.

### MariaDB 10.11 (Not MySQL)

DDEV is configured with MariaDB 10.11. The collation `utf8mb4_0900_ai_ci` is MySQL 8.0-specific and will fail on MariaDB. Use `utf8mb4_unicode_ci` instead. The DSN prefix remains `mysql:` (PDO uses the MySQL driver for MariaDB).

### Plugin Registration

The `\craft\test\Craft` Codeception module supports a `plugins` config key. Without it, the plugin is not installed in the test Craft instance and none of the plugin code is exercisable.

### Project Config in Test Database

With `projectConfig: { reset: true }`, Craft applies the project config YAML to the test database during setup. This ensures sections, entry types, and the plugin installation exist in the test environment. Without this, fixture tests that reference the `entries` section will fail.

## Acceptance Criteria

- [ ] `ddev codecept run unit` passes with a basic "hello world" unit test
- [ ] `ddev codecept run unit` passes with a fixture test that creates and queries an Entry
- [ ] `ddev codecept run functional` passes with a test that hits the homepage and gets a 200
- [ ] `ddev codecept run unit --env fast` skips DB rebuild and passes
- [ ] The `viget-a11y-checker` plugin is loaded in the test Craft instance
- [ ] All test artifacts are excluded from git and distribution archives
- [ ] A new developer can clone the repo, run `ddev start`, and have a working test setup

## Implementation Steps

### Step 1: Update DDEV Configuration

**File: `.ddev/config.yaml`**

Add a `post-start` hook to create the test database and install both sets of Composer dependencies. Add `TEST_DB_*` environment variables.

```yaml
# .ddev/config.yaml (add/merge these keys)
hooks:
  post-start:
    - composer: install
    - exec: composer install --working-dir=/var/www/html/craft-install
    - exec: mysql -uroot -proot -hdb -e "CREATE DATABASE IF NOT EXISTS test; GRANT ALL ON test.* TO 'db'@'%';"

web_environment:
  - TEST_DB_DSN=mysql:host=ddev-craft-viget-a11y-db;port=3306;dbname=test
  - TEST_DB_USER=db
  - TEST_DB_PASSWORD=db
```

Run `ddev restart` after editing so the hook creates the `test` database.

### Step 2: Install Composer Dependencies

```sh
ddev composer require --dev \
  codeception/codeception:^5.1 \
  codeception/module-asserts:^3.0 \
  codeception/module-yii2:^1.1.0
```

### Step 3: Add PSR-4 Autoload for Test Fixtures

**File: `composer.json` (root)**

Add under `autoload-dev`:

```json
{
  "autoload-dev": {
    "psr-4": {
      "vigettests\\fixtures\\": "tests/fixtures/"
    }
  }
}
```

Then dump the autoloader:

```sh
ddev composer dump-autoload -a
```

### Step 4: Create the DDEV Codecept Command

**File: `.ddev/commands/web/codecept`**

```bash
#!/bin/bash

## Usage: codecept
## Description: Run Codeception for this project

vendor/bin/codecept "$@"
```

Make it executable: `chmod +x .ddev/commands/web/codecept`

### Step 5: Create `codeception.yml`

**File: `codeception.yml`**

```yaml
actor: Tester
paths:
  tests: tests
  output: tests/_output
  data: tests/_data
  support: tests/_support
  envs: tests/_envs
bootstrap: _bootstrap.php
params:
  - env
  - tests/.env
modules:
  config:
    \craft\test\Craft:
      configFile: 'tests/_craft/config/test.php'
      entryUrl: 'https://craft-viget-a11y.ddev.site/index.php'
      projectConfig: { folder: 'craft-install/config/project', reset: true }
      migrations: []
      plugins:
        viget-a11y-checker:
          class: viget\a11ychecker\Plugin
      cleanup: true
      transaction: true
      dbSetup: { clean: true, setupCraft: true, applyMigrations: true }
env:
  fast:
    modules:
      config:
        \craft\test\Craft:
          dbSetup: { clean: false, setupCraft: false, applyMigrations: false }
```

Key differences from the generic guide:
- `entryUrl` uses the actual DDEV site URL with HTTPS
- `projectConfig.folder` points to `craft-install/config/project` (where the real project config lives)
- `projectConfig.reset` is `true` so sections/entry types exist in the test DB
- `plugins` registers the a11y checker plugin

### Step 5b: Create `codeception-fast.yml` (Optional, for PHPStorm)

**File: `codeception-fast.yml`**

```yaml
actor: Tester
paths:
  tests: tests
  output: tests/_output
  data: tests/_data
  support: tests/_support
  envs: tests/_envs
bootstrap: _bootstrap.php
params:
  - env
  - tests/.env
modules:
  config:
    \craft\test\Craft:
      configFile: 'tests/_craft/config/test.php'
      entryUrl: 'https://craft-viget-a11y.ddev.site/index.php'
      projectConfig: { folder: 'craft-install/config/project', reset: false }
      migrations: []
      plugins:
        viget-a11y-checker:
          class: viget\a11ychecker\Plugin
      cleanup: true
      transaction: true
      dbSetup: { clean: false, setupCraft: false, applyMigrations: false }
```

Point PHPStorm's test framework config at this file so "Run Test" in the gutter always runs fast.

### Step 6: Create `tests/.env`

**File: `tests/.env`**

```env
PRIMARY_SITE_URL="https://craft-viget-a11y.ddev.site"
```

### Step 7: Create the Bootstrap File

**File: `tests/_bootstrap.php`**

This is the critical file that bridges the two-composer architecture:

```php
<?php

use craft\test\TestSetup;

ini_set('date.timezone', 'UTC');
date_default_timezone_set('UTC');

// Paths relative to this project's two-composer architecture:
// - Plugin source lives at repo root
// - Craft CMS app lives in craft-install/
$rootPath = dirname(__DIR__);

define('CRAFT_TESTS_PATH', __DIR__);
define('CRAFT_STORAGE_PATH', __DIR__ . '/_craft/storage');
define('CRAFT_TEMPLATES_PATH', __DIR__ . '/_craft/templates');
define('CRAFT_CONFIG_PATH', __DIR__ . '/_craft/config');
define('CRAFT_MIGRATIONS_PATH', __DIR__ . '/_craft/migrations');
define('CRAFT_TRANSLATIONS_PATH', __DIR__ . '/_craft/translations');

// Point Craft at craft-install/ for its vendor dir and base path
define('CRAFT_VENDOR_PATH', $rootPath . '/craft-install/vendor');
define('CRAFT_BASE_PATH', $rootPath . '/craft-install');

// Load Craft's autoloader first (includes Yii2, Craft, and the symlinked plugin)
require $rootPath . '/craft-install/vendor/autoload.php';

// Load the root autoloader second (includes Codeception, test fixtures, helpers)
require $rootPath . '/vendor/autoload.php';

$devMode = true;

TestSetup::configureCraft();
```

### Step 8: Create the Test Craft Config Directory

#### Directory structure

```
tests/
  _craft/
    config/
      test.php
      db.php
      general.php
    storage/
      .gitignore
      runtime/
        .gitignore
    templates/
    migrations/
    translations/
```

#### `tests/_craft/config/test.php`

```php
<?php

use craft\test\TestSetup;

return TestSetup::createTestCraftObjectConfig();
```

#### `tests/_craft/config/db.php`

```php
<?php

use craft\helpers\App;

return [
    'dsn' => App::env('TEST_DB_DSN'),
    'user' => App::env('TEST_DB_USER'),
    'password' => App::env('TEST_DB_PASSWORD'),
    'tablePrefix' => 'test_',
    'charset' => 'utf8mb4',
    'collation' => 'utf8mb4_unicode_ci',
];
```

Note: Uses `utf8mb4_unicode_ci` (MariaDB-compatible), not `utf8mb4_0900_ai_ci` (MySQL 8.0 only). Removed the unused `schema` key (PostgreSQL only).

#### `tests/_craft/config/general.php`

```php
<?php

return [
    'securityKey' => 'test-security-key-not-for-production',
    'enableCsrfProtection' => false,
];
```

#### `.gitignore` files for storage

`tests/_craft/storage/.gitignore` and `tests/_craft/storage/runtime/.gitignore`:
```
*
!.gitignore
```

### Step 9: Create Test Suite Configs

#### `tests/unit.suite.yml`

```yaml
actor: UnitTester
modules:
  enabled:
    - Asserts
    - \Helper\Unit
    - \craft\test\Craft
  step_decorators: ~
```

#### `tests/functional.suite.yml`

```yaml
actor: FunctionalTester
modules:
  enabled:
    - Asserts
    - \craft\test\Craft
    - \Helper\Functional
  step_decorators: ~
```

### Step 10: Create Support Classes

#### `tests/_support/UnitTester.php`

```php
<?php

class UnitTester extends \Codeception\Actor
{
    use _generated\UnitTesterActions;
}
```

#### `tests/_support/FunctionalTester.php`

```php
<?php

class FunctionalTester extends \Codeception\Actor
{
    use _generated\FunctionalTesterActions;
}
```

#### `tests/_support/Helper/Unit.php`

```php
<?php

namespace Helper;

class Unit extends \Codeception\Module
{
}
```

#### `tests/_support/Helper/Functional.php`

```php
<?php

namespace Helper;

use Codeception\Module;

class Functional extends Module
{
    public function postPage(string $page, array $params = []): void
    {
        $this->getModule('\craft\test\Craft')->_loadPage('POST', $page, $params);
    }
}
```

#### `tests/_support/_generated/.gitignore`

```
*
!.gitignore
```

### Step 11: Create Empty Required Directories

```
tests/_output/.gitignore    # contents: *\n!.gitignore
tests/_data/                # empty, add .gitkeep
tests/_envs/                # empty, add .gitkeep
tests/unit/                 # test files go here
tests/functional/           # test files go here
```

### Step 12: Build Generated Actor Files

```sh
ddev codecept build
```

### Step 13: Create the Entry Fixture

#### `tests/fixtures/EntryFixture.php`

```php
<?php

namespace vigettests\fixtures;

use craft\test\fixtures\elements\EntryFixture as CraftEntryFixture;

class EntryFixture extends CraftEntryFixture
{
    public $dataFile = __DIR__ . '/data/entries.php';
}
```

#### `tests/fixtures/data/entries.php`

```php
<?php

$section = Craft::$app->getEntries()->getSectionByHandle('entries');

if ($section === null) {
    throw new \RuntimeException(
        'Section "entries" not found. Ensure projectConfig.reset is true in codeception.yml ' .
        'and run without --env fast at least once.'
    );
}

$entryType = $section->getEntryTypes()[0];

return [
    [
        'sectionId' => $section->id,
        'typeId' => $entryType->id,
        'title' => 'Hello Fixture',
    ],
];
```

### Step 14: Write Smoke Tests

#### `tests/unit/HelloWorldTest.php`

```php
<?php

namespace unit;

use Codeception\Test\Unit;

class HelloWorldTest extends Unit
{
    public function testHelloWorld(): void
    {
        $this->assertTrue(true, 'Codeception is working');
    }
}
```

#### `tests/unit/FixtureTest.php`

```php
<?php

namespace unit;

use Codeception\Test\Unit;
use craft\elements\Entry;
use vigettests\fixtures\EntryFixture;
use UnitTester;

class FixtureTest extends Unit
{
    protected UnitTester $tester;

    public function testEntryFixtureIsCreated(): void
    {
        $this->tester->haveFixtures([
            'entries' => EntryFixture::class,
        ]);

        $entry = Entry::find()->title('Hello Fixture')->one();

        $this->assertInstanceOf(Entry::class, $entry);
        $this->assertSame('Hello Fixture', $entry->title);
    }
}
```

#### `tests/unit/PluginTest.php`

```php
<?php

namespace unit;

use Codeception\Test\Unit;
use viget\a11ychecker\Plugin;

class PluginTest extends Unit
{
    public function testPluginIsInstalled(): void
    {
        $plugin = Plugin::getInstance();

        $this->assertInstanceOf(Plugin::class, $plugin);
        $this->assertSame('viget-a11y-checker', $plugin->handle);
    }
}
```

#### `tests/functional/HelloWorldCest.php`

```php
<?php

namespace functional;

use FunctionalTester;

class HelloWorldCest
{
    public function helloWorld(FunctionalTester $I): void
    {
        $I->amOnPage('/');
        $I->seeResponseCodeIs(200);
    }
}
```

### Step 15: Run the Tests

First run (sets up the DB from scratch — slow):

```sh
ddev codecept run unit
ddev codecept run functional
```

Subsequent runs (fast, skips DB rebuild):

```sh
ddev codecept run unit --env fast
ddev codecept run functional --env fast
```

Run a single test:

```sh
ddev codecept run unit PluginTest --env fast
ddev codecept run unit FixtureTest --env fast
```

### Step 16: Update .gitignore and .gitattributes

**Append to `.gitignore`:**

```
tests/_output/
tests/_support/_generated/
tests/_craft/storage/
tests/.env
```

**Append to `.gitattributes`:**

```
codeception.yml export-ignore
codeception-fast.yml export-ignore
```

**Append to `composer.json` `archive.exclude`:**

```json
"codeception.yml", "codeception-fast.yml"
```

### Step 17: Update CLAUDE.md

Update the stale references in CLAUDE.md — the namespace, package name, and handle are all outdated (still say `viget\ddev`, `viget/ddev-plugin`, `ddev-plugin`). Also add a "Testing" section documenting the test commands.

## Dependencies & Risks

**Dependencies:**
- DDEV must be running (`ddev start`)
- `craft-install/vendor/` must be populated (handled by post-start hook)
- Craft project config must be applied to the main install first

**Risks:**
- **Bootstrap path issues** — The two-autoloader setup is the most fragile part. If Craft can't find its classes, nothing works. The bootstrap file in Step 7 handles this, but future Craft updates could change expectations.
- **First run is slow** — Craft applies all migrations to the test DB on first run. This is expected but may surprise developers.
- **Fixture fragility** — Fixture data files execute PHP at include time. If sections or entry types change, fixtures break silently.

## Success Metrics

- All 4 smoke tests pass on first try after setup
- `--env fast` runs complete in under 5 seconds
- A teammate can follow the setup without assistance

## References & Research

### Internal References
- Existing guide: `docs/plans/CODECEPTION_SETUP_PLAN.md`
- Plugin entry point: `src/Plugin.php`
- Root composer: `composer.json`
- DDEV config: `.ddev/config.yaml`
- Craft project config: `craft-install/config/project/project.yaml`
- Brainstorm (testing decision): `docs/brainstorms/2026-02-13-craft-plugin-starter-repo-brainstorm.md`

### Vendor References
- Craft test module: `craft-install/vendor/craftcms/cms/src/test/Craft.php`
- Craft TestSetup: `craft-install/vendor/craftcms/cms/src/test/TestSetup.php`
- Example test suite: `craft-install/vendor/craftcms/cms/src/test/internal/example-test-suite/`

## Gotchas

1. **First run is slow.** The first `ddev codecept run` without `--env fast` rebuilds the test DB from scratch (applies all Craft migrations). After that, use `--env fast`.
2. **Fixture errors?** Drop the `--env fast` flag to let Codeception rebuild the test database.
3. **MariaDB, not MySQL.** This project uses MariaDB 10.11. The collation must be `utf8mb4_unicode_ci`, not MySQL's `utf8mb4_0900_ai_ci`.
4. **Two autoloaders.** The bootstrap loads `craft-install/vendor/autoload.php` first (Craft), then root `vendor/autoload.php` (Codeception + fixtures). If you see "class not found" errors, check the load order.
5. **CSRF is disabled in tests.** The test `general.php` sets `enableCsrfProtection => false`. POST endpoint CSRF handling is not tested.
6. **Test DB is separate.** The `test` database is created by the DDEV `post-start` hook. Credentials come from env vars (`TEST_DB_*`), not from the main `.env`.
7. **Plugin must be registered.** The `plugins` key in `codeception.yml` is required for the plugin to be loaded during tests. Without it, `Plugin::getInstance()` returns null.
