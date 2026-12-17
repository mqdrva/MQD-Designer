import {UUID, checkoutMatches} from './contract.js';

export async function recordHatPayment(db, session, event) {
  const id = String(session?.metadata?.mqd_hat_quote || '');
  if (!UUID.test(id)) return {status:400, body:{error:'Invalid hat quote reference'}};
  if (session.payment_status !== 'paid') return {status:200, body:{received:true, ignored:true}};

  const {data:row, error:readError} = await db.from('mqd_hat_quotes')
    .select('id,revision,checkout_id,approved,paid_at').eq('id',id).maybeSingle();
  if (readError) throw readError;
  if (!row || !checkoutMatches(session,row)) return {status:409, body:{error:'Hat quote payment requires review'}};
  if (row.paid_at) return {status:200, body:{received:true, status:'paid'}};

  const {error} = await db.from('mqd_hat_quotes').update({
    paid_at:Number.isFinite(event.created) ? new Date(event.created * 1000).toISOString() : new Date().toISOString(),
    paid_shipping:session.collected_information?.shipping_details || session.shipping_details || null,
  }).eq('id',id).eq('checkout_id',session.id).eq('revision',row.revision).is('paid_at',null);
  if (error) throw error;
  return {status:200, body:{received:true, status:'paid'}};
}
