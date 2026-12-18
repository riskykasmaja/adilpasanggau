<?php
/**
 * Pengujian unit TurnstileService (fail-closed verification tanpa panggilan jaringan nyata).
 */
declare(strict_types=1);

use App\Services\TurnstileService;

$tests = [];

$tests['TurnstileService: nonaktif ketika sitekey dan secret kosong'] = static function (): void {
    $svc = new TurnstileService('', '', []);
    TestAssert::isFalse($svc->isEnabled());
    TestAssert::same('', $svc->siteKey());
    $res = $svc->verify('', 'litigant_register', '127.0.0.1');
    TestAssert::isTrue($res['ok']);
};

$tests['TurnstileService: tolak token kosong, aksi salah, hostname asing, dan gagal jaringan'] = static function (): void {
    $empty = new TurnstileService('site', 'secret', ['antrean.pa-sanggau.go.id'], static fn() => '{"success":true}');
    TestAssert::isFalse($empty->verify('', 'litigant_register', '1.1.1.1')['ok']);

    $wrongAction = new TurnstileService(
        'site',
        'secret',
        ['antrean.pa-sanggau.go.id'],
        static fn() => '{"success":true,"action":"staff_login","hostname":"antrean.pa-sanggau.go.id"}'
    );
    TestAssert::isFalse($wrongAction->verify('tok', 'litigant_register', '1.1.1.1')['ok']);

    $wrongHost = new TurnstileService(
        'site',
        'secret',
        ['antrean.pa-sanggau.go.id'],
        static fn() => '{"success":true,"action":"litigant_register","hostname":"evil.example.com"}'
    );
    TestAssert::isFalse($wrongHost->verify('tok', 'litigant_register', '1.1.1.1')['ok']);

    $netFail = new TurnstileService('site', 'secret', ['antrean.pa-sanggau.go.id'], static fn() => null);
    TestAssert::isFalse($netFail->verify('tok', 'litigant_register', '1.1.1.1')['ok']);
};

$tests['TurnstileService: terima token valid dengan action dan hostname cocok'] = static function (): void {
    $ok = new TurnstileService(
        'site',
        'secret',
        ['antrean.pa-sanggau.go.id'],
        static fn() => '{"success":true,"action":"litigant_register","hostname":"antrean.pa-sanggau.go.id"}'
    );
    TestAssert::isTrue($ok->verify('valid-token', 'litigant_register', '1.1.1.1')['ok']);
};

return $tests;
