import { getI18n, getLocale } from '@/lib/i18n';

export async function generateMetadata() {
  return { title: (await getI18n()).t('Privacy policy') };
}

const UPDATED = '2026-12-22';
const CONTACT = 'privacy@shortcut.app';

type Section = { h: string; p: string[] };

const EN: Section[] = [
  { h: 'Who we are', p: ['Shortcut is a booking service for barbershops in Egypt. This policy covers the Shortcut website and the Shortcut apps for iPhone and Android. It explains what we collect, why, and the choices you have.'] },
  { h: 'What we collect', p: [
    'Your phone number, which is how you sign in. We send a one-time code to it by text message.',
    'Your name, if you give it, so the shop knows who is coming.',
    'Your bookings: the shop, barber, service, time, price and any note you add.',
    'Shops you save, so we can show them to you again.',
    'A push notification token from your device, if you allow notifications, so we can tell you about your bookings.',
    'Basic technical records (such as IP address and app version) that our servers keep for security and to fix problems.',
  ] },
  { h: 'Payments', p: ['If a shop asks for a deposit or you pay online, the payment is handled by the payment company the platform uses (Paymob, Kashier or Geidea). We never see or store your full card number. We keep the amount, the status and the payment company\u2019s reference.'] },
  { h: 'How we use it', p: ['To make and manage your bookings, to send you confirmations and reminders by text and push notification, to stop abuse such as fake bookings, and to keep the service working. We do not sell your information and we do not show you third-party advertising.'] },
  { h: 'Who we share it with', p: [
    'The shop you book with sees your name, phone number and booking so they can serve you.',
    'Service providers that run parts of Shortcut for us: hosting (DigitalOcean), text messages, push notifications (Apple, Google Firebase and Expo) and payments. They may only use it to provide their service to us.',
    'Authorities, when the law requires it.',
  ] },
  { h: 'How long we keep it', p: ['We keep your account and bookings while your account is open. Shops keep booking records for their accounts. When you delete your account we remove your personal details within 30 days, except records we must keep by law, such as payment records.'] },
  { h: 'Your choices', p: ['You can change your name in your profile, turn notifications off in your device settings, and sign out at any time. To see the data we hold about you, correct it, or delete your account, contact us at the address below and we will reply within 30 days.'] },
  { h: 'Children', p: ['Shortcut is not meant for children under 13, and we do not knowingly collect their information.'] },
  { h: 'Changes', p: ['If we change this policy we will update the date on this page, and tell you in the app if the change is important.'] },
  { h: 'Contact', p: [`Questions or requests: ${CONTACT}`] },
];

const AR: Section[] = [
  { h: 'من نحن', p: ['شورتكت خدمة حجز لصالونات الحلاقة في مصر. تشمل هذه السياسة موقع شورتكت وتطبيقات شورتكت على آيفون وأندرويد، وتوضح ما نجمعه ولماذا، والاختيارات المتاحة لك.'] },
  { h: 'ما نجمعه', p: [
    'رقم موبايلك، وهو طريقة تسجيل الدخول. نرسل إليه رمزًا لمرة واحدة برسالة نصية.',
    'اسمك إن أضفته، ليعرف الصالون من القادم.',
    'حجوزاتك: الصالون والحلاق والخدمة والموعد والسعر وأي ملاحظة تضيفها.',
    'الصالونات التي تحفظها، لنعرضها لك مرة أخرى.',
    'رمز الإشعارات من جهازك إن سمحت بالإشعارات، لنخبرك بحجوزاتك.',
    'سجلات تقنية أساسية (مثل عنوان IP وإصدار التطبيق) تحتفظ بها خوادمنا للأمان وإصلاح المشكلات.',
  ] },
  { h: 'المدفوعات', p: ['إذا طلب الصالون عربونًا أو دفعت أونلاين، تتولى الدفع شركة الدفع التي تستخدمها المنصة (Paymob أو Kashier أو Geidea). لا نرى رقم بطاقتك كاملًا ولا نحتفظ به. نحتفظ فقط بالمبلغ والحالة ومرجع شركة الدفع.'] },
  { h: 'كيف نستخدمها', p: ['لإنشاء حجوزاتك وإدارتها، ولإرسال التأكيدات والتذكيرات برسائل نصية وإشعارات، ولمنع إساءة الاستخدام مثل الحجوزات الوهمية، وللحفاظ على عمل الخدمة. لا نبيع بياناتك ولا نعرض عليك إعلانات من جهات أخرى.'] },
  { h: 'مع من نشاركها', p: [
    'الصالون الذي تحجز فيه يرى اسمك ورقمك وحجزك ليخدمك.',
    'مقدمو خدمات يشغّلون أجزاء من شورتكت لنا: الاستضافة (DigitalOcean) والرسائل النصية والإشعارات (Apple وGoogle Firebase وExpo) والمدفوعات. لا يجوز لهم استخدامها إلا لتقديم خدمتهم لنا.',
    'الجهات الرسمية عندما يُلزمنا القانون بذلك.',
  ] },
  { h: 'مدة الاحتفاظ', p: ['نحتفظ بحسابك وحجوزاتك طالما حسابك مفتوح. تحتفظ الصالونات بسجلات الحجوزات لحساباتها. عند حذف حسابك نزيل بياناتك الشخصية خلال 30 يومًا، إلا السجلات التي يُلزمنا القانون بحفظها مثل سجلات الدفع.'] },
  { h: 'اختياراتك', p: ['يمكنك تغيير اسمك من ملفك الشخصي، وإيقاف الإشعارات من إعدادات جهازك، وتسجيل الخروج في أي وقت. لرؤية بياناتك لدينا أو تصحيحها أو حذف حسابك، راسلنا على العنوان أدناه وسنرد خلال 30 يومًا.'] },
  { h: 'الأطفال', p: ['شورتكت غير مخصص للأطفال دون 13 عامًا، ولا نجمع بياناتهم عن علم.'] },
  { h: 'التغييرات', p: ['إذا غيّرنا هذه السياسة سنحدّث التاريخ في هذه الصفحة، ونخبرك في التطبيق إن كان التغيير مهمًا.'] },
  { h: 'التواصل', p: [`للأسئلة والطلبات: ${CONTACT}`] },
];

export default async function Privacy() {
  const [{ t }, locale] = await Promise.all([getI18n(), getLocale()]);
  const sections = locale === 'ar' ? AR : EN;
  return (
    <div className="container narrow page stack" style={{ ['--gap' as string]: '20px' }}>
      <div className="stack" style={{ ['--gap' as string]: '6px' }}>
        <h1>{t('Privacy policy')}</h1>
        <p className="muted">{t('Last updated')}: {new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'long', timeZone: 'Africa/Cairo' }).format(new Date(`${UPDATED}T12:00:00Z`))}</p>
      </div>
      {sections.map((s) => (
        <section key={s.h} className="stack" style={{ ['--gap' as string]: '8px' }}>
          <h2>{s.h}</h2>
          {s.p.length > 1
            ? <ul className="stack" style={{ margin: 0, paddingInlineStart: 20, ['--gap' as string]: '6px' }}>{s.p.map((x) => <li key={x}>{x}</li>)}</ul>
            : <p>{s.p[0]}</p>}
        </section>
      ))}
    </div>
  );
}
