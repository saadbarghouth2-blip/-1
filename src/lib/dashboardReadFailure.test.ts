import { describe,it,expect } from 'vitest';
import { dashboardReadFailure } from './dashboardReadFailure';
describe('background dashboard access failures',()=>{
 it('recognizes plain Supabase permission and expired-session objects',()=>{for(const error of [{code:'42501',message:'blocked'},{code:'PGRST301',message:'expired'},{status:401},{status:403},{code:'403'}])expect(dashboardReadFailure(error).accessDenied).toBe(true);});
 it('recognizes the service authorization refusal and preserves its message',()=>{const message='This account is not allowed to view admin dashboard data.';expect(dashboardReadFailure(new Error(message))).toEqual({message,accessDenied:true});});
 it('marks network/database failures stale without misclassifying them as another account',()=>{expect(dashboardReadFailure({message:'network offline',code:'08006'})).toEqual({message:'network offline',accessDenied:false});expect(dashboardReadFailure(null).accessDenied).toBe(false);});
});
