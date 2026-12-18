<?php
/* إعدادات الباقات والحدود — عدّل الأرقام هنا فقط، ولا تكتبها داخل الكود.
   null = غير محدود. الأسعار بالدولار (مطابقة Hotmart؛ السعر الفعلي يُحدَّد في Hotmart). */
return [
    // تاريخ بدء تطبيق الحدود. قبله لا يُمنع أحد (مهلة المستخدمين الحاليين)، وتُعرض لهم الأرقام فقط.
    // مفتاح enforce = false يوقف التطبيق كلياً مهما كان التاريخ.
    'currency' => '$',
    'enforce' => true,
    'enforce_from' => '2027-02-16',          // ٦٠ يوماً من تاريخ إطلاق النظام (2026-12-18)
    'grace_days_failed_payment' => 7,        // مهلة السماح بعد فشل الدفع قبل التحويل للقراءة فقط
    'trial_days' => 14,                      // تجربة بكل ميزات باقة «مدرسة» ثم العودة للمجانية
    'trial_plan' => 'school',
    'launch_offer' => ['slots' => 50, 'note' => 'سعر ثابت لأول سنة'],
    'referral_bonus_days' => 30,

    'plans' => [
        'free' => [
            'name' => 'مجانية', 'price_month' => 0, 'price_year' => 0,
            'limits' => ['teachers' => 0, 'halaqat' => 1, 'students' => 10],
            'features' => ['certificates' => false, 'period_reports' => false, 'parent_student_roles' => false, 'stats' => false],
        ],
        'teacher' => [
            'name' => 'معلم', 'price_month' => 5, 'price_year' => 51,
            'limits' => ['teachers' => 0, 'halaqat' => 3, 'students' => 40],
            'features' => ['certificates' => true, 'period_reports' => true, 'parent_student_roles' => false, 'stats' => false],
        ],
        'school' => [
            'name' => 'مدرسة / جمعية', 'price_month' => 26, 'price_year' => 264,
            'limits' => ['teachers' => 10, 'halaqat' => 20, 'students' => 200],
            'features' => ['certificates' => true, 'period_reports' => true, 'parent_student_roles' => true, 'stats' => true],
        ],
        'enterprise' => [
            'name' => 'مؤسسات', 'price_month' => null, 'price_year' => null,
            'limits' => ['teachers' => null, 'halaqat' => null, 'students' => null],
            'features' => ['certificates' => true, 'period_reports' => true, 'parent_student_roles' => true, 'stats' => true],
        ],
    ],

    'offers' => ['1x74nv4u' => ['teacher', 'month'], 'nxm8m9pn' => ['teacher', 'year'], 'v9of8ex3' => ['school', 'month'], '1foiidlt' => ['school', 'year']],
    // روابط الدفع (Hotmart) — تُملأ لاحقاً من جهة المالك. المفتاح: الباقة ثم الدورة.
    'pay_links' => [
        'teacher' => ['month' => 'https://pay.hotmart.com/E109041744T?off=1x74nv4u', 'year' => 'https://pay.hotmart.com/E109041744T?off=nxm8m9pn'],
        'school'  => ['month' => 'https://pay.hotmart.com/E109041744T?off=v9of8ex3', 'year' => 'https://pay.hotmart.com/E109041744T?off=1foiidlt'],
    ],
];
