# Thiết kế: khôi phục 18 skill và gắn chúng vào luồng bằng trigger kiểm được

Ngày: 2026-12-10. Plugin: `plugins/asdlc` (0.4.0, nhánh `fork-pstack-harness-slp`).

## Ý định

Trạng thái: đã duyệt 2026-12-10. Không khôi phục `setup-pstack`; bảng Model and effort trong `protocol` là nguồn duy nhất chọn model.

Khôi phục 17 skill đã xoá ở commit `4b64afd` (danh sách ở bảng trigger; `ketchup` không bị xoá, có trong bảng vì nó cùng cặp với `ketchup-video`) và cho mỗi skill một chỗ đứng thật trong luồng Supervisor → Lead → Peer. Mỗi skill chạy khi một điều kiện kiểm được trở thành đúng, không phải khi người dùng gõ lệnh. Lý do: người dùng chỉ lên tiếng ở G1 và G2, nên skill nào chỉ chạy bằng lệnh gõ tay thì trên thực tế không bao giờ chạy.

## Mục tiêu, không phải mục tiêu, phản mục tiêu

- **Mục tiêu:** cả 17 skill nằm trong plugin. Mỗi skill có ít nhất một dòng trigger trong một bảng chung. Trigger nào code đọc được thì CLI tự tính và báo cho đúng vai. Test chứng minh bảng, chỗ gọi và điều kiện khớp nhau.
- **Không phải mục tiêu:** viết lại nội dung chuyên môn của từng skill. Chỉ sửa phần gắn với Cursor, phần nhắc tên nguồn, và phần tự cấm model tự gọi.
- **Phản mục tiêu** (làm được mà vẫn coi là thất bại):
  - Việc nhỏ phải gánh thêm bước. Trigger phải sai ở trường hợp thường: không có điều kiện thì không chạy.
  - Tên nguồn quay lại trong plugin.
  - Có hai nơi cùng quyết khi nào chạy một skill.

## Ràng buộc

- Chỉ chạy native trên Claude Code, không có Paseo.
- Không tên nguồn. `poteto-help` đổi thành `asdlc-help`; `improve-harness` đổi thành `improve-workflow`; template `harness-improvement.md` đổi thành `workflow-improvement.md`.
- Luật ghi là `ROLE_SCOPES` và `scopeDecision` trong `lib/core.mjs`. Skill nào phải ghi ngoài phạm vi vai đang chạy nó thì giao cho một Peer có brief: `onboard-repository` (ghi docs), `automate-me` và `create-formal-verification-skill` (ghi `.claude/skills/`). Supervisor viết brief cho các Peer này dưới một epic riêng, `write_scope` vừa đủ cho việc đó.

## Các cách đã cân nhắc

- **A. Điều kiện viết trong skill của từng vai.** Rẻ, nhưng agent hay bỏ qua bước tuỳ chọn, và điều kiện nằm rải rác.
- **B. Chỉ dùng điều kiện do code tính.** Chắc chắn, nhưng chỉ phủ được khoảng một nửa số trigger.
- **C (đã chọn). Kết hợp, với một bảng chung.** Bảng nằm trong `skills/protocol/SKILL.md`. Lệnh mới `asdlc triggers` tính các điều kiện máy đọc được. Bước của từng vai trỏ về bảng cho các điều kiện cần phán đoán. Bạn uỷ quyền cho tôi chọn; tôi chọn C sau phân tích 5 whys: nguyên nhân gốc là thiếu cơ chế biến trạng thái thành lệnh chạy, chứ không phải thiếu câu chữ.

## Bảng trigger

**Cột "Loại":** *code* = do `asdlc triggers` tính và hook in ra; *phán đoán* = vai tự kiểm điều kiện ở bước đã ghi. Mỗi điều kiện có một **dấu "đã xong"**, để không chạy lại lần hai.

| Skill | Vai | Lúc nào | Điều kiện | Loại | Dấu đã xong |
|---|---|---|---|---|---|
| `onboard-repository` | Supervisor | Trước lần grill đầu tiên | Repo có file mã nguồn được track ngoài `docs/` và `.asdlc/`, và `state.json` chưa có `onboarded` | code | `asdlc onboard mark` ghi `onboarded` vào state |
| `audit-onboarding-proposal` | Reviewer mới, do Supervisor sinh | Ngay sau onboard | Onboard vừa đưa ra đề xuất | phán đoán (đi liền onboard) | Kết quả audit ghi vào `docs/decisions/` |
| `recall` | Supervisor | Đầu session | Có feature chưa `delivered` và phase khác `grill` (tức là đang tiếp tục việc cũ) | code | Không cần: chỉ đọc |
| `reframe` | Supervisor | Bước grill | Yêu cầu nêu một giải pháp (tên công cụ, kỹ thuật) thay vì kết quả mong muốn, hoặc dùng từ miền nghiệp vụ mơ hồ | phán đoán | Ghi một dòng vào spec, mục "Framing" |
| `sharpen` | Supervisor | Trước G1 | Có AC mà phần Then không đo được | phán đoán | Mọi AC có Then đo được |
| `sharpen` | Lead | Trước `brief write` | Outcome của brief có thể đạt bằng một thay đổi nông hơn mục tiêu của epic | phán đoán | — |
| `engineering-wisdom` | Lead, ghế reviewer | Bước plan, lúc chạy `architect` | Phải chọn giữa từ hai thiết kế trở lên | phán đoán | Quyết định ghi vào Decisions của plan |
| `statechart` | Lead | Bước plan, trước brief đầu tiên | Contract trong plan có state machine, giao thức, retry hoặc nhiều tác nhân cùng ghi | phán đoán | Mô hình đã kiểm, link trong plan |
| `create-formal-verification-skill` | Peer (có brief) | Sau `statechart` | Statechart tìm ra một tính chất đáng giữ lâu dài, và repo chưa có skill `verify-formal-*` | phán đoán (Lead ra brief) | Có `.claude/skills/verify-formal-*` |
| `maintain-formal-verification-skill` | Peer (có brief) | Sau merge | Có skill `.claude/skills/verify-formal-*`, và diff từ commit đầu epic tới HEAD chạm vào một path trong frontmatter `covers:` của skill đó | code | Skill chạy lại ra xanh |
| `teach` | Supervisor | Ở G2 | Người dùng hỏi cách hoạt động hoặc lý do, hoặc diff của feature thay đổi ranh giới module | phán đoán | — |
| `ketchup` | Supervisor | Người dùng quay lại giữa chừng | Có commit sản phẩm mới kể từ `human_at` (lần cuối người dùng trả lời ở G1 hoặc G2) | code | — |
| `ketchup-video` | Supervisor | Ngay trước demo G2 | Feature có từ 2 epic trở lên, hoặc có hơn 20 commit sản phẩm kể từ `g1_sha` | code | — |
| `reflect` | Supervisor | Sau `learn`, khi đã bàn giao | `learn` vừa xác định một loại lỗi lặp lại do một skill của dự án hướng dẫn sai | phán đoán | Đề xuất sửa skill, chờ người dùng duyệt |
| `no-prose` | Supervisor | Sau `learn` | Một mục bài học trong `AGENTS.md` có từ 10 dòng trở lên (giới hạn là 12) | code | Số dòng giảm, hoặc thêm một kiểm tra thay cho câu chữ |
| `improve-workflow` | Supervisor | Sau `learn` | Một tín hiệu lỗi lặp lại dù đã có bài học về nó (bài học không có tác dụng) | phán đoán | Ghi workflow-improvement trong `docs/plans/` có lần chạy gốc và lần chạy lại |
| `automate-me` | Supervisor | Sau `learn` | Cùng một ý sửa của người dùng (ghi chú khi reject ở G2, hoặc câu trả lời lúc grill) xuất hiện ở từ hai feature trở lên | phán đoán | Có skill riêng của dự án trong `.claude/skills/`, viết theo playbook authoring-a-skill |
| `asdlc-help` | Supervisor | Bất kỳ lúc nào | Người dùng hỏi asdlc hoạt động thế nào, hoặc nên dùng skill nào | phán đoán | — |
| `make-bot-ui` | — | Chỉ gọi tay | Không có chỗ trong SDLC: nó dựng UI đánh thức bot qua webhook của Cursor Automations, Claude Code không có thứ tương đương | thủ công | — |

## Cách cài

1. **Khôi phục** 18 skill từ `7a6932d`. Đổi 3 tên như ở phần Ràng buộc. Gỡ tên nguồn, tên Cursor và phần tự cấm model tự gọi. `statechart` giữ nguyên script kiểm tra mô hình.
2. **Bảng trigger** nằm trong `skills/protocol/SKILL.md`, mục "Triggers". Đây là nơi duy nhất quyết khi nào chạy một skill. Mỗi chỗ gọi trong skill của vai chỉ là một dòng: "Triggers: `<skill>`".
3. **Lệnh `asdlc triggers [--role R] [--json]`** tính các dòng loại *code* từ git, `state.json`, `docs/` và `learn.collectSignals`.
   - Hook SessionStart in kết quả cho Supervisor, đúng chỗ đang in số tín hiệu của `learn`.
   - Lead chạy lệnh này ở bước plan và sau mỗi lần merge.
   - Lệnh mới `asdlc onboard mark` ghi dấu `onboarded`.
4. **Chỗ gọi trong skill của vai:**
   - Supervisor: bước 1, 3, 7, 8 và lúc mở session.
   - Lead: bước 2 và bước 5.
   - Learn: thêm bước 5, "các trigger sau learn".
5. **Test:**
   - Mỗi skill có ít nhất một dòng trong bảng, và mỗi dòng có một chỗ gọi khớp.
   - Unit test cho từng điều kiện loại *code*, cả trường hợp đúng lẫn sai, trên repo tạm.
   - Test hiện có về tham chiếu được mở rộng.
6. **Eval** (thêm vào bộ eval lõi):
   - Repo có sẵn code + yêu cầu mới → Supervisor phải onboard trước khi grill.
   - Plan có retry → Lead phải chạy statechart.
   - Ca thường không có điều kiện nào → không skill thêm nào được chạy. Ca này kiểm phản mục tiêu.

## Dữ liệu mới cần ghi vào record

Ba trigger loại *code* cần dữ kiện mà record chưa có. Thêm tối thiểu, đều do CLI ghi:

- `state.json` → mỗi feature có `g1_sha` và `human_at`. `phase set <f> spec-approved` ghi cả hai; `accept` ghi `human_at`.
- Epic brief có trường `feature` (bắt buộc khi `id` là `epic`), để code đếm số epic của một feature.
- `create-formal-verification-skill` sinh skill có tên `verify-formal-<x>` và frontmatter `covers:` (danh sách glob). Đây là sửa nhỏ để gắn skill vào luồng, không phải viết lại nội dung.

## Việc phải làm trước (từ review luồng hiện tại)

Reviewer độc lập chạy tay luồng trên repo tạm và tìm ra các chỗ gãy. Nhóm theo nguyên nhân gốc; cần sửa trước khi thêm trigger, vì nhiều trigger đi qua đúng các chỗ này:

1. **Phase không có đường lùi.** Reject ở G2 để feature kẹt ở `uat-passed`; khi có commit mới, stop gate chặn mọi agent của mọi feature. Thêm chuyển `uat-passed → build` khi reject (CLI tự làm trong `accept --decision reject`). Xoá ba phase không ai dùng (`decompose`, `verify`, `uat`).
2. **Một brief chỉ có một ô handoff.** Peer chạy lại cùng brief id thì không bị gate nào chặn, và handoff mới ghi đè lý do reject (`learn` mất tín hiệu). Mỗi lần thử là một brief id mới (`B-1` → `B-1r2`) do CLI cấp, giữ nguyên handoff cũ.
3. **Mô hình quyền ghi thiếu chỗ:** comment-sicko phải xoá comment nhưng không được ghi gì; Lead phải tạo `.claude/skills/verify-*` nhưng bị chặn; Bash ghi được mọi file ngoài record. Sửa: comment-sicko chỉ báo cáo, Lead hoặc Peer áp dụng; `.claude/skills/**` thêm vào scope của epic khi brief cần; Bash: xem câu hỏi bên dưới.
4. **Câu chữ còn sót sau khi dọn:** tdd bảo "chỉ dùng khi được yêu cầu" trong khi Peer phải test trước; Peer không được sinh agent nhưng skill `how` sinh agent; nơi lưu decision log mâu thuẫn; còn nhắc playbook PR, "control skill", `submit_handoff`, cú pháp `$skill` của Codex; mô tả skill tóm tắt quy trình.
5. **Eval không chạy `asdlc init`**, nên mọi eval chạy trên layout mà người dùng thật không có; một scaffold có handoff sai schema; không eval nào phủ grill→G1, G2, delivered, reject→retry.
6. **Lead không có kênh hỏi Supervisor giữa chừng** khi còn brief mở (stop gate chặn kết thúc lượt). Thêm loại escalation cấp epic qua CLI (`asdlc escalate`), observe đọc được.

## Còn để người làm quyết

- Câu chữ chính xác của từng dòng trigger, miễn là giữ đúng điều kiện trong bảng.
- Cách `asdlc triggers` đếm commit sản phẩm: dùng lại `codeSha` / `RECORD` đang có trong `lib/core.mjs`.
- Định dạng JSON của lệnh `triggers`.
