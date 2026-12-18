// Reconstructed from the same original logo and quote details at submission.
export function hatForm(id,design,file,guestToken){
  const form=new FormData()
  form.set('payload',JSON.stringify({range:'hats',submissionToken:id,hat:design,
    studio:{version:1,views:{front:design.studio}}}))
  form.set('guestToken',guestToken)
  form.append('asset',file)
  form.append('assetMeta','{"zone":"front"}')
  return form
}
