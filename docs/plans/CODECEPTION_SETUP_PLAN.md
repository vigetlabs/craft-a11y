# Codeception Setup Plan for a New Craft CMS 5 Project (DDEV)

A step-by-step guide for adding Codeception 5 testing to a fresh Craft CMS 5 project running in DDEV.

---

## Prerequisites

- Craft CMS 5 installed and running in DDEV
- PHP 8.3+, MySQL 8.0
- A section called `entries` exists in the Craft CP with at least one entry type (the default `Entry` type with a `title` field is fine)

---

## Step 1: Create the Test Database

DDEV needs a separate MySQL database for tests. Add a `post-start` hook and environment variables to `.ddev/config.yaml`:

```yaml
# .ddev/config.yaml (add/merge these keys)
hooks:
  post-start:
    - composer: install
    - exec: mysql -uroot -proot -hdb -e "CREATE DATABASE IF NOT EXISTS test; GRANT ALL ON test.* TO 'db'@'%';"

web_environment:
  # ... your existing env vars ...
  - TEST_DB_DSN=mysql:host=ddev-${DDEV_SITENAME}-db;port=3306;dbname=test
  - TEST_DB_USER=db
  - TEST_DB_PASSWORD=db
```

After editing, run `ddev restart` so the hook creates the `test` database.

---

## Step 2: Install Composer Dependencies

```sh
ddev composer require --dev \
  codeception/codeception:^5.1 \
  codeception/module-asserts:^3.0 \
  codeception/module-yii2:^1.1.0
```

---

## Step 3: Add PSR-4 Autoload for Test Namespaces

In `composer.json`, add under `autoload-dev` (create the key if it doesn't exist):

```json
{
  "autoload-dev": {
    "psr-4": {
      "mytests\\fixtures\\": "tests/fixtures/"
    }
  }
}
```

Then dump the autoloader:

```sh
ddev composer dump-autoload -a
```

---

## Step 4: Create the DDEV Codecept Command

Create `.ddev/commands/web/codecept.sh`:

```sh
## Usage: codecept
## Description: Run codeception for this project
vendor/bin/codecept "$@"
```

This lets you run `ddev codecept run unit` etc.

---

## Step 5: Create the Root `codeception.yml`

```yaml
# codeception.yml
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
      configFile: "tests/_craft/config/test.php"
      entryUrl: "http://your-project.ddev.site/index.php"
      projectConfig: { folder: "config/project", reset: false }
      migrations: []
      cleanup: true
      transaction: true
      dbSetup: { clean: true, setupCraft: true, applyMigrations: true }
env:
  # Run with: ddev codecept run unit --env fast
  fast:
    modules:
      config:
        \craft\test\Craft:
          dbSetup: { clean: false, setupCraft: false, applyMigrations: false }
```

### Optional: `codeception-fast.yml` (for PHPStorm)

PHPStorm can be pointed at a separate config file that always skips DB setup, so you don't need `--env fast`:

```yaml
# codeception-fast.yml
actor: Tester
paths:
  tests: tests
  log: tests/_output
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
      configFile: "tests/_craft/config/test.php"
      entryUrl: "http://your-project.ddev.site/index.php"
      projectConfig: { folder: "config/project", reset: false }
      migrations: []
      cleanup: true
      transaction: true
      dbSetup: { clean: false, setupCraft: false, applyMigrations: false }
```

In PHPStorm, set the Codeception config file to `codeception-fast.yml` in **Settings > PHP > Test Frameworks**.

---

## Step 6: Create the `tests/.env` File

```env
PRIMARY_SITE_URL="http://your-project.ddev.site"
```

Add `tests/.env` to `.gitignore` if it contains any secrets. Otherwise it can be committed.

---

## Step 7: Create the Bootstrap File

Create `tests/_bootstrap.php`:

```php
<?php

use craft\test\TestSetup;

ini_set('date.timezone', 'UTC');
date_default_timezone_set('UTC');

define('CRAFT_ROOT_PATH', dirname(__DIR__));
define('CRAFT_TESTS_PATH', __DIR__);
define('CRAFT_STORAGE_PATH', __DIR__ . '/_craft/storage');
define('CRAFT_TEMPLATES_PATH', __DIR__ . '/_craft/templates');
define('CRAFT_CONFIG_PATH', __DIR__ . '/_craft/config');
define('CRAFT_MIGRATIONS_PATH', __DIR__ . '/_craft/migrations');
define('CRAFT_TRANSLATIONS_PATH', __DIR__ . '/_craft/translations');
define('CRAFT_VENDOR_PATH', dirname(__DIR__) . '/vendor');

$devMode = true;

TestSetup::configureCraft();
```

---

## Step 8: Create the Test Craft Config Directory

### Directory structure

```
tests/
  _craft/
    config/
      test.php
      db.php
      general.php
      app.php       # (optional, for registering custom modules)
    storage/
      .gitignore    # contents: *\n!.gitignore
      runtime/
        .gitignore  # contents: *\n!.gitignore
    templates/      # empty dir, or add a minimal template
    migrations/     # empty dir
    translations/   # empty dir
```

### `tests/_craft/config/test.php`

```php
<?php

use craft\test\TestSetup;

return TestSetup::createTestCraftObjectConfig();
```

### `tests/_craft/config/db.php`

```php
<?php

use craft\helpers\App;

return [
    'dsn' => App::env('TEST_DB_DSN'),
    'user' => App::env('TEST_DB_USER'),
    'password' => App::env('TEST_DB_PASSWORD'),
    'schema' => App::env('TEST_DB_SCHEMA'),
    'tablePrefix' => 'test',
    'charset' => 'utf8mb4',
    'collation' => 'utf8mb4_0900_ai_ci',
];
```

### `tests/_craft/config/general.php`

```php
<?php

return [
    'securityKey' => 'test-security-key-change-me',
    'enableCsrfProtection' => false,
];
```

### `tests/_craft/config/app.php` (optional)

Only needed if you have custom modules to register for tests:

```php
<?php

return [
    '*' => [
        'modules' => [
            // Register your custom modules here
        ],
        'bootstrap' => [
            // Bootstrap your custom modules here
        ],
    ],
];
```

### `.gitignore` files for storage

Create `tests/_craft/storage/.gitignore`:

```
*
!.gitignore
```

Create `tests/_craft/storage/runtime/.gitignore`:

```
*
!.gitignore
```

---

## Step 9: Create Test Suite Configs

### `tests/unit.suite.yml`

```yaml
actor: UnitTester
modules:
  enabled:
    - Asserts
    - \Helper\Unit
    - \craft\test\Craft
  step_decorators: ~
```

### `tests/functional.suite.yml`

```yaml
actor: FunctionalTester
modules:
  enabled:
    - Asserts
    - \craft\test\Craft
    - \Helper\Functional
  step_decorators: ~
```

---

## Step 10: Create Support Classes

### `tests/_support/UnitTester.php`

```php
<?php

class UnitTester extends \Codeception\Actor
{
    use _generated\UnitTesterActions;
}
```

### `tests/_support/FunctionalTester.php`

```php
<?php

class FunctionalTester extends \Codeception\Actor
{
    use _generated\FunctionalTesterActions;
}
```

### `tests/_support/Helper/Unit.php`

```php
<?php

namespace Helper;

class Unit extends \Codeception\Module
{
}
```

### `tests/_support/Helper/Functional.php`

```php
<?php

namespace Helper;

use Codeception\Module;

class Functional extends Module
{
    /**
     * Helper to POST to a Craft action URL.
     */
    public function postPage(string $page, array $params = []): void
    {
        $this->getModule('\craft\test\Craft')->_loadPage('POST', $page, $params);
    }
}
```

### `tests/_support/_generated/.gitignore`

```
*
!.gitignore
```

---

## Step 11: Create Empty Required Directories

```
tests/_output/.gitignore    # contents: *\n!.gitignore
tests/_data/                # empty, or add .gitkeep
tests/_envs/                # empty, or add .gitkeep
tests/unit/                 # test files go here
tests/functional/           # test files go here
```

---

## Step 12: Build the Generated Actor Files

Run Codeception's `build` command to generate the `*TesterActions` traits:

```sh
ddev codecept build
```

---

## Step 13: Create the Entry Fixture

### `tests/fixtures/EntryFixture.php`

```php
<?php

namespace mytests\fixtures;

use craft\test\fixtures\elements\EntryFixture as CraftEntryFixture;

class EntryFixture extends CraftEntryFixture
{
    public $dataFile = __DIR__ . '/data/entries.php';
}
```

### `tests/fixtures/data/entries.php`

```php
<?php

// Look up the section + entry type by handle.
// The 'entries' section ships with every Craft install.
$section = Craft::$app->getEntries()->getSectionByHandle('entries');
$entryType = $section->entryTypes[0];

return [
    [
        'sectionId' => $section->id,
        'typeId' => $entryType->id,
        'title' => 'Hello Fixture',
    ],
];
```

> **Note:** The section handle `entries` is the default section that ships with Craft 5. If your project uses a different handle, update accordingly.

---

## Step 14: Write the Unit Tests

### `tests/unit/HelloWorldTest.php`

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

### `tests/unit/FixtureTest.php`

```php
<?php

namespace unit;

use Codeception\Test\Unit;
use craft\elements\Entry;
use mytests\fixtures\EntryFixture;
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

---

## Step 15: Write the Functional Test

### `tests/functional/HelloWorldCest.php`

```php
<?php

namespace functional;

use FunctionalTester;

class HelloWorldCest
{
    public function helloWorld(FunctionalTester $I): void
    {
        // Hit the homepage and verify Craft responds
        $I->amOnPage('/');
        $I->seeResponseCodeIs(200);
    }
}
```

> **Note:** Functional tests use the `Cest` suffix (not `Test`). Each public method receives a `$I` (FunctionalTester) argument. There's no base class to extend.

---

## Step 16: Run the Tests

### First run (sets up the DB from scratch)

```sh
ddev codecept run unit
ddev codecept run functional
```

### Subsequent runs (fast mode, skips DB rebuild)

```sh
ddev codecept run unit --env fast
ddev codecept run functional --env fast
```

### Run a single test

```sh
ddev codecept run unit HelloWorldTest --env fast
ddev codecept run unit FixtureTest --env fast
ddev codecept run functional HelloWorldCest --env fast
```

---

## Summary: Full File Tree

```
.ddev/
  config.yaml                         # (modified: hooks + TEST_DB env vars)
  commands/web/
    codecept.sh                       # DDEV shortcut

codeception.yml                       # main config (full DB setup)
codeception-fast.yml                  # PHPStorm config (no DB setup)

composer.json                         # (modified: require-dev + autoload-dev)

tests/
  .env                                # PRIMARY_SITE_URL
  _bootstrap.php                      # Craft test bootstrapper
  _output/
    .gitignore
  _data/
  _envs/
  _craft/
    config/
      test.php                        # TestSetup::createTestCraftObjectConfig()
      db.php                          # test DB credentials
      general.php                     # securityKey, disable CSRF
      app.php                         # (optional) custom module registration
    storage/
      .gitignore
      runtime/
        .gitignore
    templates/
    migrations/
    translations/
  _support/
    UnitTester.php
    FunctionalTester.php
    Helper/
      Unit.php
      Functional.php
    _generated/
      .gitignore
  unit.suite.yml
  functional.suite.yml
  unit/
    HelloWorldTest.php
    FixtureTest.php
  functional/
    HelloWorldCest.php
  fixtures/
    EntryFixture.php
    data/
      entries.php
```

---

## Gotchas & Tips

1. **First run is slow.** The first `ddev codecept run` without `--env fast` rebuilds the test DB from scratch (applies all Craft migrations). After that, use `--env fast` to skip this.

2. **Fixture errors?** If you see DB/fixture errors with `--env fast`, drop the flag to let Codeception rebuild the test database.

3. **`codeception-fast.yml` is for IDEs.** It's identical to `codeception.yml` except `dbSetup` is all `false`. Point PHPStorm's test framework config at this file so "Run Test" in the gutter always runs fast.

4. **Test DB is separate.** The `test` database is created by the DDEV `post-start` hook. Credentials come from env vars (`TEST_DB_*`), not from the main `.env`.

5. **CSRF is disabled in tests.** The `general.php` test config sets `enableCsrfProtection => false` so functional test POST requests don't need tokens.

6. **Fixture data files are PHP.** They return arrays and can call `Craft::$app` to look up section/entry type IDs dynamically. This makes fixtures portable across environments.

7. **Unit tests extend `\Codeception\Test\Unit`.** Functional tests are `Cest` classes (plain classes, no base class, methods receive `$I`).

8. **Namespace conventions.** Unit test classes live in `namespace unit;`, functional in `namespace functional;`. Fixture classes use the PSR-4 namespace from `autoload-dev` (e.g., `mytests\fixtures`).
