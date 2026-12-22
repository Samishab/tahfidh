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
            'features' => ['parent_student_roles' => false],
        ],
        'teacher' => [
            'name' => 'معلم', 'price_month' => 6, 'price_year' => 59, 'price_year3' => 149,
            'limits' => ['teachers' => 0, 'halaqat' => 3, 'students' => 40],
            'features' => ['parent_student_roles' => false],
        ],
        'school' => [
            'name' => 'مدرسة / جمعية', 'price_month' => 29, 'price_year' => 290, 'price_year3' => 750,
            'limits' => ['teachers' => 10, 'halaqat' => 20, 'students' => 200],
            'features' => ['parent_student_roles' => true],
        ],
        'enterprise' => [
            'name' => 'مؤسسات', 'price_month' => null, 'price_year' => null,
            'limits' => ['teachers' => null, 'halaqat' => null, 'students' => null],
            'features' => ['parent_student_roles' => true],
        ],
    ],

    // اشتراك 3 سنوات (دفعة واحدة): أنشئ عرضاً في Hotmart ثم ضع رمزه في offers بالشكل ['teacher','year3'] ورابطه في pay_links ثم أعد بناء الموقع
    'offers' => ['1x74nv4u' => ['teacher', 'month'], 'nxm8m9pn' => ['teacher', 'year'], 'v9of8ex3' => ['school', 'month'], '1foiidlt' => ['school', 'year']],
    // روابط الدفع (Hotmart) — تُملأ لاحقاً من جهة المالك. المفتاح: الباقة ثم الدورة.
    'pay_links' => [
        'teacher' => ['month' => 'https://pay.hotmart.com/E109041744T?off=1x74nv4u', 'year' => 'https://pay.hotmart.com/E109041744T?off=nxm8m9pn', 'year3' => ''],
        'school'  => ['month' => 'https://pay.hotmart.com/E109041744T?off=v9of8ex3', 'year' => 'https://pay.hotmart.com/E109041744T?off=1foiidlt', 'year3' => ''],
    ],
];
