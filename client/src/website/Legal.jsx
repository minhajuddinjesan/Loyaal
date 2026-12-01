// Privacy policy and terms TEMPLATES. Fill in the highlighted fields and have them checked before launch.
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Logo, BRAND } from '../shared/components/Brand.jsx';
import LangSwitch from '../shared/components/LangSwitch.jsx';
import { useI18n } from '../shared/i18n/index.jsx';

const F = ({ children }) => <mark className="fill">{children}</mark>;

function Privacy() {
  return (
    <>
      <h1>Privacy policy</h1>
      <p className="muted">Last updated: <F>date</F></p>
      <h2>Who we are</h2>
      <p>{BRAND.name} is operated by <F>legal company name</F>, <F>address</F>, Belgium, company number <F>KBO/BCE number</F>. Contact: <F>privacy email</F>.</p>
      <h2>Two roles</h2>
      <p><b>Businesses (merchants)</b> that create a loyalty card are the <i>controller</i> of their customers’ data. {BRAND.name} processes that data on their behalf as <i>processor</i>, under the data processing terms in our Terms. For merchant accounts themselves (name, email, billing), {BRAND.name} is the controller.</p>
      <h2>What we collect from customers</h2>
      <ul>
        <li>First name, and optionally an email address or phone number.</li>
        <li>Your stamps, visits and rewards for each card you join, with dates and times.</li>
        <li>Whether you agreed to receive news from the business.</li>
        <li>A random identifier stored on your phone (localStorage) so the card recognises you. No tracking or advertising cookies are used.</li>
      </ul>
      <h2>Why and on what legal basis</h2>
      <p>To run the loyalty card you asked to join (consent, art. 6(1)(a) GDPR, and performance of the loyalty programme). Marketing messages only with separate consent, which you can withdraw anytime.</p>
      <h2>How long we keep it</h2>
      <p>As long as you keep the card. Cards with no activity for <F>24 months</F> are deleted. You can delete a card or all your data yourself at any time from the card page or “My cards”.</p>
      <h2>Who processes it</h2>
      <p>Hosting: <F>hosting provider, EU region</F>. Database: <F>e.g. MongoDB Atlas, EU region</F>. Payments for merchants: Stripe Payments Europe Ltd. Wallet passes: Apple and Google, only if you choose to add the card to your wallet.</p>
      <p>{BRAND.name} staff can see account and loyalty data (including an activity log of visits and rewards) only to run the service, give support and prevent fraud.</p>
      <h2>Your rights</h2>
      <p>Access, correction, deletion, restriction, portability and objection. Contact <F>privacy email</F>. You can also complain to the Belgian Data Protection Authority (Gegevensbeschermingsautoriteit / Autorité de protection des données), www.dataprotectionauthority.be.</p>
    </>
  );
}

function Terms() {
  return (
    <>
      <h1>Terms of service for businesses</h1>
      <p className="muted">Last updated: <F>date</F></p>
      <h2>The service</h2>
      <p>{BRAND.name} lets businesses create and run digital loyalty cards. The service is provided by <F>legal company name</F>, <F>address</F>, company number <F>KBO/BCE</F>, VAT <F>BE…</F>.</p>
      <h2>Price and payment</h2>
      <p>€20 per month excluding VAT, billed monthly in advance through Stripe. New accounts get a free trial of <F>1 day</F>, after which the subscription is charged automatically to the saved payment method. You can cancel anytime; the service keeps working until the end of the paid period. No refunds for partial months unless required by law.</p>
      <h2>Your responsibilities</h2>
      <ul>
        <li>You decide the rewards and honour them for your customers.</li>
        <li>You are the controller for your customers’ data and only use it for your loyalty programme and, with their consent, marketing.</li>
        <li>You keep your staff PIN and login safe.</li>
      </ul>
      <h2>Data processing</h2>
      <p>For customer data, {BRAND.name} acts as your processor under art. 28 GDPR: we only process it on your instructions, keep it confidential and secure, use sub-processors listed in the privacy policy, help you with data subject requests, and delete it when you delete your account.</p>
      <h2>Liability</h2>
      <p><F>Limitation of liability clause — have this drafted by a Belgian lawyer.</F></p>
      <h2>Governing law</h2>
      <p>Belgian law. Courts of <F>Antwerp</F> have jurisdiction.</p>
    </>
  );
}

export default function Legal({ kind }) {
  const { t } = useI18n();
  return (
    <div className="legal">
      <header className="legal__head"><Logo /><LangSwitch /></header>
      <article className="legal__body">
        <button className="link" onClick={() => window.history.length > 1 ? window.history.back() : null}><ArrowLeft size={16} /> {t('common.back')}</button>
        {kind === 'privacy' ? <Privacy /> : <Terms />}
        <p className="muted small"><Link to="/">{BRAND.name}</Link></p>
      </article>
    </div>
  );
}
