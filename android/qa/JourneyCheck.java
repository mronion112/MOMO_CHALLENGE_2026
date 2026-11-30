package vn.nhipan.trial;

import java.util.Scanner;
import static vn.nhipan.trial.Journey.Step.*;
import static vn.nhipan.trial.Journey.Status.*;

public final class JourneyCheck {
    static void need(boolean ok, String what) { if (!ok) throw new AssertionError(what); }
    static Journey review(long amount, boolean opt) {
        Journey j = new Journey(); j.consent(opt,0);
        j.next(500); j.next(700); j.next(900); j.amount = amount; j.next(1900); j.next(2900);
        need(j.step == REVIEW,"six ordered steps"); return j;
    }
    public static void main(String[] args) {
        Scanner input = new Scanner(System.in).useLocale(java.util.Locale.ROOT);
        int n=input.nextInt(), k=input.nextInt(); double t=input.nextDouble();
        double[] scales=new double[4]; double[][] rows=new double[n][4];
        for(int i=0;i<4;i++) scales[i]=input.nextDouble();
        for(double[] row:rows) for(int i=0;i<4;i++)row[i]=input.nextDouble();
        Journey.Reference m=new Journey.Reference(rows,scales,k,t);
        while(input.hasNextLong()) {
            long[] f=new long[4]; for(int i=0;i<4;i++) f[i]=input.nextLong();
            need(m.unusual(f)==input.nextBoolean(),"native and web k-NN disagree");
        }
        Journey j=review(2_000_000,true); j.invoice(true,7900); j.invoice(false,247900); j.confirm(259900,m);
        need(j.visible[5]==17000 && j.hiddenCount==0 && j.status==DONE,"in-app invoice");
        j.confirm(280000,m); need(j.balance==18_000_000,"duplicate confirm");
        j=review(2_000_000,true); j.hide(7900,false); j.show(247900); j.confirm(259900,m);
        need(j.status==DONE && j.hiddenMs==240000 && j.visible[5]==17000 && j.balance==18_000_000,"external interruption");
        j=review(2_000_000,true); j.edits=10; j.hide(7900,false); j.show(247900); j.confirm(259900,m);
        need(j.status==VERIFY,"external interruption plus repeated edits");
        j.resolve(false); j.resolve(true); need(j.status==HELD && j.balance==20_000_000,"hold is final");
        j=review(6_000_000,false); j.confirm(9000,m); need(j.status==VERIFY,"high amount");
        j.resolve(true); j.resolve(true); need(j.balance==14_000_000,"single debit after verification");
        j=review(2_000_000,true); j.hide(7900,false); j.show(247900); j.consent(false,248000);
        j.confirm(260000,m); need(j.status==DONE && j.visible[5]==0 && j.hiddenMs==0,"revocation");
        j=review(2_000_000,true); j.edit(3300); need(j.edits==1 && j.step==AMOUNT,"edit revisits amount");
        j.next(3600); j.next(3700); j.invoice(true,4000); j.confirm(4100,m); need(j.status==DRAFT,"invoice cannot confirm");
        j.cancel(); j.resolve(true); need(j.balance==20_000_000 && j.status==CANCELLED,"cancel");
        j=new Journey(); j.consent(true,0); j.next(100);j.next(200);j.next(300);j.amount=100000;j.next(400);j.next(500);j.confirm(600,m);
        need(j.fastSequence && j.status==DONE,"rapid stages are observation only");
        j=new Journey(); j.next(1);j.next(2);j.next(3); j.amount=0;j.next(4);need(j.step==AMOUNT,"reject zero");
        j.amount=20_000_001;j.next(5);need(j.step==AMOUNT,"reject over balance");
        System.out.println("PASS: six stages, two invoices, fast path, consent, edit, hold, cancellation and debit exactly once.");
    }
}
