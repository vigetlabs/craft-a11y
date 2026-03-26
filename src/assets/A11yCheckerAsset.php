<?php

namespace viget\a11ychecker\assets;

use craft\web\AssetBundle;
use craft\web\assets\cp\CpAsset;

class A11yCheckerAsset extends AssetBundle
{
    public function init(): void
    {
        $this->sourcePath = __DIR__ . '/../../resources';
        $this->depends = [CpAsset::class];
        $this->js = ['js/a11y-checker.js'];
        $this->css = ['css/a11y-checker.css'];

        parent::init();
    }
}
