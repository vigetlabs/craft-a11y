<?php

namespace viget\ddev;

use Craft;

class Plugin extends \craft\base\Plugin
{
    public function init()
    {
        parent::init();

        Craft::dd('Hello World');
    }
}