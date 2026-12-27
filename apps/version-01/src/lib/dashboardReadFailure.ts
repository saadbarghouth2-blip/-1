export function dashboardReadFailure(error:unknown){
  const value=error&&typeof error==='object'?error as {message?:unknown;code?:unknown;status?:unknown}:{};
  const message=typeof value.message==='string'?value.message:'تعذر تحديث بيانات الطلبات.';
  const accessDenied=value.status===401||value.status===403||value.status==='401'||value.status==='403'||['401','403','42501','PGRST301'].includes(String(value.code))||/not allowed|permission|unauthoriz|jwt|42501|PGRST301/i.test(message);
  return {message,accessDenied};
}
