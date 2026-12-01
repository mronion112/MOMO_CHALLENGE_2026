package vn.nhipan.trial;

import android.app.Activity;
import android.os.Bundle;
import android.os.SystemClock;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.content.res.ColorStateList;
import android.text.InputType;
import android.view.View;
import android.view.inputmethod.InputMethodManager;
import android.widget.*;
import org.json.*;
import java.nio.charset.StandardCharsets;
import java.text.NumberFormat;
import java.util.Locale;
import java.util.Scanner;

public final class WalletActivity extends Activity {
    private static final int INK = 0xff123d38, GREEN = 0xff126454, BG = 0xfff6faf8;
    private static final String[] TITLES = {"Ví TechIn Bank", "Chuyển tiền", "Nhận diện mã QR", "Nhập số tiền", "Xác thực thử", "Xem lại giao dịch"};
    private static final Locale VI = Locale.forLanguageTag("vi-VN");
    private Journey flow;
    private Journey.Reference reference;
    private LinearLayout page;
    private EditText amount;
    private String draft = "";

    private long now() { return SystemClock.elapsedRealtime(); }
    private String money(long n) { return NumberFormat.getIntegerInstance(VI).format(n) + " ₫"; }
    private int dp(int n) { return Math.round(n * getResources().getDisplayMetrics().density); }
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        getWindow().setStatusBarColor(INK);
        reference = loadModel();
        flow = saved == null ? new Journey() : (Journey) saved.getSerializable("flow");
        if (flow == null) flow = new Journey();
        // Start fresh foreground timing after Activity reconstruction.
        flow.since = -1; flow.hiddenSince = -1;
        if (saved != null) draft = saved.getString("draft", "");
        render();
    }
    private Journey.Reference loadModel() {
        try (Scanner reader = new Scanner(getAssets().open("reference.json"), StandardCharsets.UTF_8.name())) {
            JSONObject obj = new JSONObject(reader.useDelimiter("\\A").next());
            JSONArray refs = obj.getJSONArray("references"), sc = obj.getJSONArray("scale");
            double[][] rows = new double[refs.length()][sc.length()]; double[] scale = new double[sc.length()];
            for (int j = 0; j < sc.length(); j++) scale[j] = sc.getDouble(j);
            for (int i = 0; i < rows.length; i++)
                for (int j = 0; j < sc.length(); j++) rows[i][j] = refs.getJSONArray(i).getDouble(j);
            return new Journey.Reference(rows, scale, obj.getInt("k"), obj.getDouble("threshold"));
        } catch (Exception e) { throw new IllegalStateException("Invalid trial model asset", e); }
    }
    @Override protected void onStart() { super.onStart(); flow.show(now()); }
    @Override protected void onStop() { flow.hide(now(), isChangingConfigurations()); super.onStop(); }
    @Override protected void onSaveInstanceState(Bundle out) {
        long stamp = now(); flow.flush(stamp);
        if (amount != null) draft = amount.getText().toString();
        out.putSerializable("flow", flow); out.putString("draft", draft);
        // onSave may also run after onStop; resume measuring only if still visible.
        if (hasWindowFocus()) flow.enter(stamp);
        super.onSaveInstanceState(out);
    }
    private TextView text(int id, String value, int size, boolean bold) {
        TextView t = new TextView(this);
        if (id != View.NO_ID) t.setId(id);
        t.setText(value); t.setTextSize(size); t.setTextColor(INK);
        if (bold) t.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        t.setPadding(0, dp(6), 0, dp(8)); page.addView(t); return t;
    }
    private void action(int id, String label, boolean main, Runnable task) {
        Button b = new Button(this); b.setId(id); b.setText(label); b.setAllCaps(false);
        b.setTextSize(17); b.setTextColor(main ? Color.WHITE : GREEN);
        GradientDrawable shape = new GradientDrawable(); shape.setColor(main ? GREEN : 0xffe5f1ec);
        shape.setCornerRadius(dp(12)); b.setBackground(shape); b.setMinHeight(dp(50));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2); lp.topMargin = dp(10); page.addView(b, lp);
        b.setOnClickListener(v -> task.run());
    }
    private void next() { flow.next(now()); render(); }
    private void render() {
        amount = null;
        ScrollView scroll = new ScrollView(this); scroll.setFillViewport(true); scroll.setBackgroundColor(BG);
        page = new LinearLayout(this); page.setOrientation(LinearLayout.VERTICAL); page.setPadding(dp(24),dp(26),dp(24),dp(28));
        page.setFocusableInTouchMode(true); scroll.addView(page); setContentView(scroll);
        text(View.NO_ID,"TECHIN BANK   /   VÍ MÔ PHỎNG",14,true);
        if (flow.status != Journey.Status.DRAFT) { result(); return; }
        if (flow.invoice) {
            text(R.id.step_title,"Hóa đơn học phí mẫu",30,true);
            text(View.NO_ID,"Trường An Minh\nHọc phí tháng 11\n2.000.000 ₫\nTài khoản thử · 0000000202",20,false);
            action(R.id.close_invoice,"Quay lại giao dịch",true,() -> {flow.invoice(false,now()); render();}); return;
        }
        int i = flow.step.ordinal();
        text(View.NO_ID,"Bước " + (i + 1) + " / 6",15,false);
        text(R.id.step_title,TITLES[i],31,true);
        switch (flow.step) {
            case MENU:
                text(View.NO_ID,"Số dư thử",16,false); text(View.NO_ID,money(flow.balance),29,true);
                text(View.NO_ID,"Thử một giao dịch học phí bằng tiền mô phỏng. Tất cả thao tác diễn ra trên thiết bị này.",17,false);
                CheckBox opt = new CheckBox(this); opt.setId(R.id.consent); opt.setText("Đồng ý đo thời gian từng bước trong lượt này"); opt.setTextColor(INK); opt.setTextSize(16); opt.setChecked(flow.consent); page.addView(opt);
                opt.setOnCheckedChangeListener((b,on) -> flow.consent(on,now()));
                action(R.id.open_wallet,"Mở menu giao dịch",true,this::next); break;
            case TRANSFER:
                text(View.NO_ID,"Chọn dịch vụ để bắt đầu chuyển tiền cho người nhận mới.",18,false);
                action(R.id.choose_transfer,"Chuyển bằng QR mẫu",true,this::next); break;
            case QR:
                ImageView qr = new ImageView(this); qr.setImageResource(R.drawable.invoice_qr);
                qr.setContentDescription("QR thử của Trường An Minh"); page.addView(qr,new LinearLayout.LayoutParams(-1,dp(164)));
                text(View.NO_ID,"Trường An Minh · 0000000202\nMã QR mẫu dùng trong bài thử học phí.",18,false);
                action(R.id.use_sample_qr,"Dùng người nhận từ mã mẫu",true,this::next); break;
            case AMOUNT:
                text(View.NO_ID,"Chuyển cho Trường An Minh. Hóa đơn mẫu trị giá 2.000.000 ₫.",18,false);
                amount = new EditText(this); amount.setId(R.id.amount); amount.setInputType(InputType.TYPE_CLASS_NUMBER);
                amount.setSingleLine(true); amount.setHint("Số tiền (VND)"); amount.setText(draft); page.addView(amount);
                action(R.id.review_amount,"Tiếp tục xác thực",true,() -> {
                    draft = amount.getText().toString().trim();
                    try { flow.amount = Long.parseLong(draft); } catch (NumberFormatException e) { flow.amount = 0; }
                    if (flow.amount <= 0 || flow.amount > flow.balance) { amount.setError("Nhập số tiền từ 1 ₫ đến " + money(flow.balance)); return; }
                    ((InputMethodManager)getSystemService(INPUT_METHOD_SERVICE)).hideSoftInputFromWindow(amount.getWindowToken(),0); next();
                }); break;
            case AUTH:
                text(View.NO_ID,"Xác nhận danh tính giả lập để mở bước xem lại. Không cần nhập mật khẩu hay dùng vân tay.",18,false);
                action(R.id.authenticate_trial,"Xác thực mô phỏng",true,this::next); break;
            case REVIEW:
                text(View.NO_ID,money(flow.amount),29,true); text(View.NO_ID,"Người nhận mới · Trường An Minh\nTài khoản thử 0000000202",18,false);
                action(R.id.open_invoice,"Tra hóa đơn mẫu",false,() -> {flow.invoice(true,now());render();});
                action(R.id.edit_amount,"Sửa số tiền",false,() -> {flow.edit(now());render();});
                action(R.id.confirm_transfer,"Xác nhận giao dịch thử",true,() -> {flow.confirm(now(),reference);render();}); break;
        }
        if (i > 0 && flow.consent) action(R.id.consent,"Tắt đo và xóa số liệu lượt này",false,() -> { if (amount != null) draft = amount.getText().toString(); flow.consent(false,now()); render(); });
        if (i > 0) action(R.id.cancel_transfer,"Hủy lượt chuyển",false,() -> {flow.cancel();render();});
    }
    private void result() {
        boolean verify = flow.status == Journey.Status.VERIFY;
        String title = verify ? "Kiểm tra trước khi chuyển" : flow.status == Journey.Status.DONE ? "Đã chuyển tiền thử" : flow.status == Journey.Status.HELD ? "Đã giữ giao dịch" : "Đã hủy lượt chuyển";
        text(R.id.result,title,30,true);
        text(View.NO_ID,"Số dư thử · " + money(flow.balance),20,true);
        if (!flow.reason.isEmpty()) text(View.NO_ID,flow.reason,17,false);
        if (verify) {
            text(View.NO_ID,"Có ai yêu cầu bạn chuyển tiền gấp để bảo vệ tài khoản? Bạn có thể giữ lệnh và tự gọi ngân hàng qua số chính thức.",17,false);
            action(R.id.hold_transfer,"Giữ lại để kiểm tra",true,() -> {flow.resolve(false);render();});
            action(R.id.continue_verified,"Tôi đã đối chiếu · chuyển thử",false,() -> {flow.resolve(true);render();});
        }
        if (flow.consent && flow.status != Journey.Status.CANCELLED) {
            StringBuilder detail = new StringBuilder("Số liệu trước xác nhận");
            for (int j = 0; j < TITLES.length; j++) detail.append("\n").append(TITLES[j]).append(" · ").append(flow.visited[j] ? flow.visible[j] + " ms" : "chưa đo");
            detail.append("\nRời màn hình xem lại: ").append(flow.hiddenCount).append(" lần · ").append(flow.hiddenMs).append(" ms. Sửa: ").append(flow.edits);
            detail.append(flow.fastSequence ? "\nCó cụm bước nhanh theo luật thử. Chỉ ghi nhận để đối chiếu." : "\nChưa ghi nhận cụm bước nhanh theo luật thử.");
            detail.append("\nk-NN dùng 12 mẫu tự tạo ở bước xem lại. Chưa có số đo hiệu quả phát hiện gian lận.");
            text(R.id.evidence,detail.toString(),16,false);
        }
        if (!verify) action(R.id.new_trial,"Bắt đầu lượt mới",true,() -> {long balance=flow.balance; flow=new Journey();flow.balance=balance;draft="";render();});
    }
    @Override public void onBackPressed() {
        if (flow.invoice) {flow.invoice(false,now());render();}
        else if (flow.status == Journey.Status.DRAFT && flow.step != Journey.Step.MENU) {flow.cancel();render();}
        else super.onBackPressed();
    }
}
