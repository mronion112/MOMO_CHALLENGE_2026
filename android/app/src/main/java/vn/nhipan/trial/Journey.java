package vn.nhipan.trial;

import java.io.Serializable;
import java.util.Arrays;

/** A local trial wallet. Only completed trials debit the simulated session balance. */
final class Journey implements Serializable {
    private static final long serialVersionUID = 1L;
    enum Step { MENU, TRANSFER, QR, AMOUNT, AUTH, REVIEW }
    enum Status { DRAFT, VERIFY, HELD, DONE, CANCELLED }
    Step step = Step.MENU;
    Status status = Status.DRAFT;
    long balance = 20_000_000L, amount;
    boolean consent, invoice;
    final long[] visible = new long[Step.values().length];
    final boolean[] visited = new boolean[Step.values().length];
    int edits, hiddenCount;
    long hiddenMs, since = -1, hiddenSince = -1;
    String reason = "";
    boolean fastSequence;

    private boolean measuring() { return consent && status == Status.DRAFT && !invoice; }
    void enter(long now) {
        if (measuring() && since < 0) {
            since = now;
            visited[step.ordinal()] = true;
        }
    }
    void flush(long now) {
        if (since >= 0) visible[step.ordinal()] += Math.max(0L, now - since);
        since = -1;
    }
    void hide(long now, boolean changesConfig) {
        flush(now);
        if (!changesConfig && measuring() && step == Step.REVIEW && hiddenSince < 0) {
            hiddenSince = now;
            hiddenCount++;
        }
    }
    void show(long now) {
        if (hiddenSince >= 0) hiddenMs += Math.max(0L, now - hiddenSince);
        hiddenSince = -1;
        enter(now);
    }
    void consent(boolean on, long now) {
        flush(now);
        consent = on;
        if (!on) {
            Arrays.fill(visible, 0);
            Arrays.fill(visited, false);
            edits = hiddenCount = 0; hiddenMs = 0; hiddenSince = -1;
        }
        enter(now);
    }
    void next(long now) {
        if (status != Status.DRAFT || invoice || step == Step.REVIEW) return;
        if (step == Step.AMOUNT && (amount <= 0 || amount > balance)) return;
        flush(now);
        step = Step.values()[step.ordinal() + 1];
        enter(now);
    }
    void edit(long now) {
        if (status != Status.DRAFT || step != Step.REVIEW || invoice) return;
        flush(now); if (consent) edits++; step = Step.AMOUNT; enter(now);
    }
    void invoice(boolean open, long now) {
        if (status != Status.DRAFT || step != Step.REVIEW) return;
        flush(now); invoice = open; enter(now);
    }
    void confirm(long now, Reference model) {
        if (status != Status.DRAFT || step != Step.REVIEW || invoice || amount <= 0 || amount > balance) return;
        flush(now);
        int shortSteps = 0;
        for (int i = Step.TRANSFER.ordinal(); i <= Step.REVIEW.ordinal(); i++)
            if (visited[i] && visible[i] < 1000) shortSteps++;
        fastSequence = consent && shortSteps >= 3;
        boolean distant = consent && model.unusual(visible[5], edits, hiddenCount, hiddenMs);
        if (amount > 5_000_000L) {
            reason = "Người nhận mới và số tiền trên 5 triệu đồng."; status = Status.VERIFY;
        } else if (amount > 500_000L && distant) {
            reason = "Người nhận mới, số tiền ở dải trung bình và thao tác xem lại khác bộ mẫu minh họa."; status = Status.VERIFY;
        } else {
            reason = consent ? "Chưa đủ căn cứ để hỏi thêm. Riêng việc rời ví không làm phát sinh cảnh báo." : "Đã kiểm tra theo người nhận và số tiền.";
            complete();
        }
    }
    void resolve(boolean proceed) {
        if (status != Status.VERIFY) return;
        if (proceed) complete(); else status = Status.HELD;
    }
    void cancel() { if (status == Status.DRAFT) { status = Status.CANCELLED; invoice = false; since = -1; } }
    private void complete() { balance -= amount; status = Status.DONE; }

    static final class Reference {
        final double[][] rows;
        final double[] scale;
        final int k;
        final double threshold;
        Reference(double[][] rows, double[] scale, int k, double threshold) {
            this.rows = rows; this.scale = scale; this.k = k; this.threshold = threshold;
        }
        boolean unusual(long... input) {
            if (distance(input) <= threshold) return false;
            if (input[2] == 0 && input[3] == 0) return true;
            return distance(input[0], input[1], 0, 0) > threshold;
        }
        private double distance(long... input) {
            double[] distances = new double[rows.length];
            for (int i = 0; i < rows.length; i++) {
                double sum = 0;
                for (int j = 0; j < scale.length; j++) {
                    double delta = (input[j] - rows[i][j]) / scale[j]; sum += delta * delta;
                }
                distances[i] = Math.sqrt(sum);
            }
            Arrays.sort(distances);
            double sum = 0;
            for (int i = 0; i < k; i++) sum += distances[i];
            return sum / k;
        }
    }
}
