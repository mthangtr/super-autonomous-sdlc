# SPEC: Super Autonomous SDLC

> Trạng thái: v0.3.0, đã build và eval (v0.3.0 chưa chạy lại eval). Ngày 2026-12-10.
> Cơ sở: các báo cáo research nội bộ (không đưa vào repo). Spec này chỉ nêu kết quả cần đạt, ràng buộc, rủi ro và checkpoint, không viết sẵn phần cài đặt.

## 1. Sản phẩm là gì

Đây là một bộ công cụ để người dùng chỉ nói yêu cầu và dùng sản phẩm cuối. Mọi việc ở giữa do Claude Code làm:
- phỏng vấn,
- viết spec,
- thiết kế,
- code,
- test,
- UAT,
- bàn giao.

Bộ công cụ gồm hai phần:

1. **`asdlc`**: plugin Claude Code. Đây là phần lõi, gồm skill, agent, hook, script kiểm tra và template. Nó chứa toàn bộ quy trình và luật. Cài vào máy nào có Claude Code là chạy được.
2. **`asdlc-paseo`**: plugin Paseo. Phần này lo runtime và giao diện: tạo cây agent, hiển thị ai đang làm gì, cổng duyệt, thông báo. Nếu sau này đổi UI thì chỉ thay phần này, phần lõi giữ nguyên.

### Không làm

- Không dựng database task hay control-plane riêng. Repo là nguồn sự thật duy nhất.
- Không dùng tmux, cũng không dùng Agent Teams (đang thử nghiệm). Paseo đã làm phần này.
- Không chạy SLP cho thay đổi nhỏ. Việc nhỏ đi đường tắt (§6.4).
- Không bật `bypassPermissions` cho mọi agent.

## 2. Người dùng làm gì

Người dùng chỉ nói chuyện với Supervisor, và chỉ phải quyết ở hai chỗ:

| Cổng | Khi nào | Người dùng nhận | Người dùng trả lời |
|---|---|---|---|
| G1: Duyệt spec | Sau phỏng vấn | `docs/product/<feature>/spec.md` gồm acceptance criteria, phạm vi, ngoài phạm vi | Duyệt, sửa, hoặc hỏi lại |
| G2: Xem demo UAT | Sau khi UAT tự động pass | Trang demo gồm từng kịch bản, kết quả, video hoặc screenshot hoặc log, kèm SHA | Accept (bàn giao) hoặc Reject kèm lý do (quay lại vòng sửa) |

Ngoài hai cổng này, hệ thống chỉ hỏi người dùng khi gặp quyết định chính sách quan trọng mà chưa ai chốt, ví dụ đổi mục tiêu, đổi chi phí, hay một đánh đổi mà spec không nói tới. Mỗi lần hỏi, Supervisor gom câu hỏi lại và luôn kèm một đề xuất trả lời.

## 3. Thế nào là Done

Một feature chỉ Done khi đủ cả ba điều kiện:
1. Mọi acceptance criterion trong spec đều có bằng chứng UAT với verdict `VERIFIED`. Bằng chứng gắn với đúng commit SHA sẽ bàn giao.
2. Bằng chứng do một UAT Verifier độc lập sinh ra, không phải agent đã viết code.
3. Người dùng đã accept ở G2.

Kết quả `INCONCLUSIVE` không phải pass. Test unit xanh, review đạt hay type-check sạch đều chưa phải Done.

## 4. Vai trò

Mô hình SLP lấy ý tưởng từ codex-room-setup và bài viết của vhlam.com.

| Vai | Làm | Không được làm | Enforce bằng |
|---|---|---|---|
| Supervisor (1 cho mỗi dự án) | Phỏng vấn người dùng; viết spec và acceptance; chia epic cho các Lead; theo dõi tiến độ và lệch hướng; trình G1/G2; mang thay đổi mục tiêu hay chi phí lên người dùng | Sửa code; ACCEPT/REJECT kết quả kỹ thuật; chỉ đạo Peer mà không qua Lead | Allowlist tool (không có Edit/Write ngoài `docs/product`, `docs/decisions`); tool `spawn_lead` |
| Lead (1 cho mỗi epic hoặc feature) | Viết contract plan; chia việc cho Peer theo write-scope; đánh giá bằng chứng; tích hợp; ACCEPT/REJECT handoff; yêu cầu UAT | Tự làm UAT cho feature của mình; viết lượng code lớn; nói chuyện thẳng với người dùng | Tool `spawn_peer`, `accept_handoff`, `request_uat`; hook chặn Stop khi còn handoff chưa xử lý |
| Peer | Một outcome, một write-scope; TDD; phản biện tiền đề kèm bằng chứng | Spawn agent khác; sửa ngoài write-scope; tự ACCEPT việc của mình | Không có tool spawn; hook PreToolUse chặn ghi ngoài scope; tool `submit_handoff` |
| UAT Verifier (một loại Peer) | Chạy kịch bản UAT trên app thật; ghi bằng chứng | Sửa code sản phẩm | Tool chỉ đọc cộng tool `record_uat_evidence`; chạy ở context sạch |

Một số loại Peer khác: Implementer, Reviewer, Auditor (kiểm chất lượng TDD và e2e), Architect.

Có bốn quy tắc bắt buộc:
- Mỗi phần đang thay đổi chỉ có một chủ sở hữu, cho đến khi bàn giao tường minh.
- Quyền sửa tách khỏi quyền phản biện. Peer được yêu cầu sửa ở phần của người khác, nhưng không được ghi đè.
- Phản biện phải đi đủ chuỗi: phát hiện → bằng chứng (ví dụ một test tái hiện) → Lead quyết → bằng chứng mới trên đúng state sẽ được chấp nhận. Phản biện là quyền, không phải nghĩa vụ. Không dùng prompt kiểu "tìm lỗ hổng đi" để ép agent bịa ra phản đối.
- Người dùng chỉ chat với Supervisor. Paseo không khoá được composer của agent đang chạy (spike S2), nên quy tắc này được giữ bằng hai cách:
  - UI chỉ mở chat của Supervisor.
  - Lead và Peer chuyển tiếp mọi tin nhắn từ người dùng về Supervisor, không làm theo.

## 5. Repo là nguồn sự thật

Mọi trạng thái nằm trong repo của dự án đích và trong git. Mọi agent đều đọc và cập nhật được.

| Đường dẫn | Chứa |
|---|---|
| `AGENTS.md`, `CLAUDE.md` (khối managed) | Lối vào cho agent và quy ước của dự án |
| `docs/product/<feature>/spec.md` | Intent và acceptance criteria. Mỗi criterion có một ID (`AC-<feature>-<n>`) |
| `docs/decisions/NNNN-*.md` | ADR, cho các quyết định lâu dài |
| `docs/plans/active/`, `docs/plans/completed/` | Contract plan của Lead, mỗi plan một file |
| `docs/handoffs/<epic>/` | Brief và handoff dạng JSON, đã qua validate |
| `docs/uat/<feature>/<sha>/` | Manifest bằng chứng và các file đi kèm (video, ảnh, log) |
| `docs/uat/drivers/` | UAT driver riêng của dự án, sinh ra và được duy trì tự động |
| `.asdlc/state.json` | Con trỏ trạng thái pipeline hiện tại (phase, epic, ngân sách). Chỉ là cache, dựng lại được từ các file trên |

Quy tắc:
- Tài liệu lỗi thời thì xoá khỏi cây thư mục, lịch sử nằm trong git. Như vậy agent chỉ tìm thấy thông tin đang còn hiệu lực.
- Luật nào đã được chấp nhận thì chuyển thành check chạy được (skill `encode-invariant`).
- Có đúng một lệnh kiểm tra trước merge cho mỗi dự án, do Lead thiết lập ngay ở epic đầu tiên.

## 6. Pipeline

```
Intake ─► Grill ─► Spec ─►[G1]─► Decompose ─► Build ─► Verify ─► UAT ─►[G2]─► Deliver
                                     ▲                    │        │
                                     └──── reopen ◄───────┴────────┘
```

### 6.1 Các phase

| Phase | Ai làm | Kết quả | Đi tiếp khi |
|---|---|---|---|
| Intake và Grill | Supervisor (skill `grilling`) | Cây quyết định đã giải xong. Các dữ kiện về repo hay công nghệ do một subagent context sạch tra cứu | Không còn câu hỏi mở và người dùng xác nhận đã hiểu như nhau |
| Spec | Supervisor (skill `to-spec`, mở rộng) | `spec.md`: vấn đề, giải pháp, user story, acceptance (Given/When/Then cộng ID), ngoài phạm vi, loại dự án, adapter UAT cần dùng | G1 được duyệt |
| Decompose | Supervisor chia epic, Lead làm `to-tickets` và contract plan | Mỗi epic có một plan khoá các hợp đồng: API, invariant, ngữ nghĩa lỗi, test chứng minh. Tên hàm và cấu trúc code để Peer quyết | Plan có đủ mục và mọi AC đều được một ticket phủ |
| Build | Peer (TDD, mỗi Peer một worktree) | Commit kèm test, và một handoff | Handoff hợp lệ |
| Verify | Lead điều phối các Peer Reviewer và Auditor | Hai reviewer song song rồi tổng hợp (thermos); `interrogate` chỉ giữ phát hiện nào chạy lại chứng minh được; lệnh premerge pass | Lead ACCEPT ở mức `e2e-verified` trở lên |
| UAT | UAT Verifier | Manifest bằng chứng cho từng AC trên đúng SHA | Mọi AC đều `VERIFIED` |
| Demo và Deliver | Supervisor | Trang demo ở G2; merge; báo cáo bàn giao | Người dùng accept |

### 6.2 Brief và handoff

Đây là hợp đồng dữ liệu. Code validate các trường, không để LLM tự diễn giải.

**Brief** (từ trên xuống):
- `outcome`, `why`
- `mandatory_constraints` (ràng buộc thật, đã kiểm)
- `current_design` (đánh dấu là còn được phản biện)
- `write_scope`, `dependencies`
- `acceptance_evidence` (cần nộp bằng chứng gì)
- `reopen_condition`, `budget` (số vòng, chi phí)

**Handoff** (từ dưới lên):
- `status`
- `candidate` (branch và SHA)
- `paths`
- `verification` (gồm `level`, các lệnh đã chạy, output tóm tắt cùng đường dẫn log)
- `residual_risk`
- `escalation`: một trong `none | REOPEN_REQUEST | DEPENDENCY_REQUEST | BLOCKED`
- `failure_class` khi thất bại: `cap-hit | env | network | tool-error | unknown`

**Mức verification**, từ thấp đến cao:
- `type-check-only`
- `unit-test-verified`
- `e2e-verified`
- `live-uat-verified`

Hai trạng thái lỗi: `verifier-blocked` (môi trường hỏng, không phải pass yếu) và `verifier-failed`.

Chỉ đọc diff thì không được tính là verify.

### 6.3 Ngân sách và escalation

- Mỗi brief có ngân sách vòng và chi phí. Hết ngân sách thì escalate lên cấp trên kèm handoff `BLOCKED`.
- Một handoff thất bại được retry theo `failure_class`, tối đa 2 lần. Sau đó escalate.
- Phát hiện không tiến triển: sau N vòng mà SHA không đổi và tập test fail không đổi thì escalate.
- Andon: khi có file cờ `.asdlc/andon`, mọi lệnh spawn dừng lại. Supervisor hoặc người dùng là người gỡ cờ.
- Escalation đi theo thứ tự Peer → Lead → Supervisor → người dùng. Chỉ Supervisor được hỏi người dùng.

### 6.4 Đường tắt

Thay đổi nhỏ là thay đổi mà Supervisor đánh giá đủ cả ba điều kiện:
- chỉ một write-scope,
- không đổi API dùng chung hay invariant,
- dưới khoảng 1 giờ làm.

Với thay đổi nhỏ, Supervisor giao thẳng cho một Lead. Lead tự làm hoặc dùng một Peer. Bước UAT và G2 vẫn bắt buộc. Spec rút gọn còn acceptance criteria, và G1 có thể gộp với tin nhắn xác nhận yêu cầu.

## 7. UAT

### 7.1 Driver theo loại dự án

UAT driver là một interface chung. Spec của từng feature ghi rõ dùng adapter nào.

| Adapter | Điều khiển | Bằng chứng | Thứ tự làm |
|---|---|---|---|
| `web` | Trình duyệt (agent-browser hoặc Playwright) | Video, screenshot, console log, network log | M3 |
| `api` | HTTP, gRPC | Cặp request/response, mã trạng thái, so khớp schema | M3 |
| `cli` | PTY | Bản ghi terminal, exit code | M3 |
| `mobile` | Simulator hoặc emulator | Video, screenshot | M5 |
| `desktop` | Electron, hoặc app native qua accessibility API | Video, screenshot | M5 |

Driver riêng của từng dự án được sinh và duy trì bằng `create-verification-skill` / `maintain-verification-skill` (fork từ pstack). Hai skill này kèm bản đồ tính năng, ánh xạ AC sang kịch bản.

### 7.2 Manifest bằng chứng

Mỗi AC có một bản ghi, theo format `verify-this`:
- `claim`, `baseline`, `treatment`, `observed`
- `verdict`: một trong `VERIFIED | NOT VERIFIED | INCONCLUSIVE`
- `artifacts[]`
- `driver`, `sha`, `verifier_agent_id`, `timestamp`

Manifest chỉ được ghi qua tool `record_uat_evidence`. Tool này:
- kiểm SHA hiện tại,
- kiểm agent gọi tool đúng là UAT Verifier của feature đó,
- tính checksum cho các artifact.

### 7.3 Vì sao verifier phải độc lập

Spike S3 cho thấy model từ chối bịa bằng chứng. Nhưng gate vẫn không được dựa vào thiện chí của model. Vì vậy:
- Agent viết code không có tool ghi bằng chứng.
- Gate kiểm cả nguồn gốc của manifest (verifier nào, SHA nào), không chỉ kiểm nội dung.

## 8. Enforcement

Mỗi cổng quan trọng có một cơ chế máy kiểm được, vì agent có thể bỏ qua luật chỉ viết bằng prose:

| Luật | Cơ chế |
|---|---|
| Không Done khi chưa có bằng chứng | Hook `Stop` và `SubagentStop` của Claude Code gọi script `asdlc verify-gate` (code, không dùng LLM). Script đọc manifest và SHA, nếu thiếu thì trả `{"decision":"block"}` |
| Gate không chặn mãi được (sau khoảng 12 lần, session vẫn kết thúc; spike S3) | Script tự đếm số vòng qua `stop_hook_active` và một file state. Vượt ngưỡng thì ghi handoff `BLOCKED` và báo lên cấp trên. Phía Paseo, hook `agent.turn.after` chạy observer sau mỗi lượt của Lead và gửi phát hiện cho Supervisor |
| Peer không ghi ngoài write-scope | Hook `PreToolUse` cho Edit/Write so đường dẫn với `write_scope` trong brief |
| Handoff đúng schema | Tool `submit_handoff` validate bằng Zod. Sai schema thì tool trả lỗi |
| Chỉ Lead được ACCEPT, chỉ Supervisor được hỏi người dùng | Tool được cấp theo label `asdlc.role` trong hook `agent.open.before` |
| Tự trị mà không bật bypass | Chính sách permission theo vai: allowlist lệnh cho từng vai, cộng hook `agent.permission.before` tự trả lời trong policy. Ngoài policy thì escalate lên Supervisor |
| Phát hiện lệch giao thức | Observer theo kiểu paseo-supervision: code thu thập dữ kiện (brief, handoff, thứ tự), một Claude judge trả lời các câu hỏi nguyên tử, fail-closed, rồi cảnh báo Supervisor |

## 9. Runtime và UI trên Paseo

### 9.1 Runtime

Spike S1 đã kiểm phần này chạy được.

- Mỗi vai là một agent của Paseo chạy provider `claude`, có label `asdlc.role` cùng metadata (`asdlc.epic`, `asdlc.feature`, `asdlc.brief`).
- Agent spawn từ bên trong một agent khác thì Paseo tự gắn `parentAgentId`. Archive Supervisor thì toàn bộ cây bị archive theo.
- Mỗi Peer làm trong một worktree riêng (`--new-workspace worktree`). Lead lo việc tích hợp.
- Native subagent của Claude Code chỉ dùng cho helper ngắn bên trong một agent, như tra cứu hay grep. Paseo vẫn hiển thị chúng qua panel `paseo/subagent`.
- Model và effort không cố định theo vai: ai spawn agent thì chọn cho việc đó theo bảng trong `asdlc:protocol` (Supervisor chọn cho Lead, Lead chọn cho Peer và reviewer). Khi không chắc: Lead dùng Opus mức high, Peer và reviewer dùng Sonnet mức medium.

### 9.2 Đóng góp của plugin `asdlc-paseo`

| Đóng góp | Mục đích |
|---|---|
| Sidebar view "SDLC" | Cây Supervisor → Lead → Peer cho mỗi dự án, gồm trạng thái, phase, ngân sách đã dùng. Bấm vào Supervisor thì mở chat. Bấm vào Lead/Peer thì mở panel chỉ xem |
| Agent panel "Brief / Handoff" | Brief hiện tại, handoff gần nhất, mức verification |
| Screen "Gate" | G1: xem và duyệt spec. G2: xem demo UAT (từng AC, artifact, SHA) và bấm Accept hoặc Reject kèm lý do |
| Agent tool (`defineAgentTool`) | `spawn_lead`, `spawn_peer`, `submit_handoff`, `accept_handoff`, `request_uat`, `record_uat_evidence`, `raise_andon`. Cấp theo vai |
| Hook `agent.open.before` | Nạp giao thức SLP của vai và trạng thái đọc từ repo vào system prompt; cấp tool theo vai |
| Hook `agent.turn.after` | Kiểm handoff hay escalation; gửi follow-up; cập nhật `.asdlc/state.json` |
| Hook `agent.permission.before` | Chính sách permission theo vai (§8) |
| Notifications | Báo người dùng khi cần duyệt G1/G2, khi andon được bật, hoặc khi có escalation lên tới người dùng |
| Workspace row badge | Phase hiện tại và số AC đã `VERIFIED` trên tổng số AC |

Điều kiện trước: `pluginsEnabled` trên daemon. Trên máy này hiện đang tắt, và chỉ bật khi người dùng đồng ý.

## 10. Nguồn fork và ghi công

pstack và repository-harness được fork nguyên vẹn vào `plugins/asdlc` (v0.3.0). `plugins/asdlc/UPSTREAM.md` ghi commit gốc và nơi đặt từng phần; `NOTICE` ghi copyright. Từ commit fork trở đi, bản copy là của repo này; muốn lấy thay đổi mới của upstream thì diff upstream giữa commit đã ghi và head mới rồi áp tay.

| Nguồn | License | Lấy |
|---|---|---|
| repository-harness @485fd40 | MIT © 2025 Hoang Nguyen | Fork toàn bộ. 5 skill vào `skills/`; phần còn lại (crate Rust, script, test, docs) ở `upstream/repository-harness/`. Bộ docs cài cho dự án (WORKFLOW, map, template decision/exec-plan/runbook, pattern encode) nằm ở `templates/record/`, `asdlc init` cài vào dự án |
| codex-room-setup | Không có file license | Chỉ lấy ý tưởng: bảng phân quyền, brief/handoff, token escalation. Viết lại cho Claude Code, có ghi credit |
| paseo-supervision | Apache-2.0 | Thiết kế observer: code giữ dữ kiện, LLM trả lời câu hỏi nguyên tử, fail-closed |
| pstack 0.15.51 (cursor/plugins @688d288e, bản gốc Cursor) | MIT © 2026 Lauren Tan | Fork toàn bộ: 60 skill (poteto-mode và 22 playbook, swarm, arena, interrogate, figure-it-out, show-me-your-work, 24 principle, …) vào `skills/`, agent vào `agents/`, docs/automations/assets ở `upstream/pstack/`. Tên Cursor được đổi sang Claude Code/Paseo qua `skills/poteto-mode/references/runtime.md` |
| cursor/plugins | MIT © Cursor | ralph-loop (gate dựa trên bằng chứng), thermos, advisor, verify-this, loop-on-ci, deslop. Phần giao thức của orchestrate (schema handoff, mức verification, phân loại lỗi, andon) |
| mattpocock/skills | MIT © 2026 Matt Pocock | `grilling` (kèm stub `grill-me`), `to-spec`, `to-tickets`, `domain-modeling` |
| Paseo | Apache-2.0 | Không fork. Viết plugin trên API công khai |

## 11. Học từ chính mình

- Một hook đếm turn và thời gian. Tới ngưỡng thì một subagent đọc các transcript mới cùng handoff thất bại và các lần verifier từ chối.
- Subagent này ghi bài học vào `AGENTS.md`, tối đa 12 gạch đầu dòng mỗi mục, có chấm mức tin cậy.
- Đo outcome, không đếm hoạt động: tỉ lệ G2 accept ngay lần đầu, số vòng reopen, chi phí cho mỗi AC. Mọi cơ chế mới phải chứng minh được nó cải thiện ít nhất một chỉ số này. Không đạt thì bỏ.

## 12. Milestone

Mỗi milestone có tiêu chí kiểm được. Mốc sau dùng mốc trước để tự kiểm.

| Mốc | Kết quả | Kiểm bằng |
|---|---|---|
| M0. Khung plugin | Plugin `asdlc` (manifest, skill vendor kèm NOTICE) cài được bằng `--plugin-dir`; `asdlc-paseo` khởi tạo được | `claude plugin validate`, typecheck, `paseo plugin ls` báo `running` (sau khi người dùng bật plugin) |
| M1. Giao thức và gate | Schema brief/handoff/manifest; script `verify-gate`; hook Stop/SubagentStop/PreToolUse; ngân sách vòng; andon | Test script với bằng chứng thiếu, sai SHA, sai verifier và vượt ngân sách. Mọi trường hợp đều phải bị chặn hoặc escalate đúng |
| M2. Cây SLP trên Paseo | Tool spawn theo vai; cấp tool qua `agent.open.before`; chính sách permission; sidebar view | Một dự án mẫu: Supervisor spawn Lead, Lead spawn hai Peer; cây hiển thị đúng; Peer không spawn được; ghi ngoài scope bị chặn |
| M3. UAT web, API, CLI | Interface driver và ba adapter; tool `record_uat_evidence`; screen G2 | Ba dự án mẫu (web, API, CLI), mỗi dự án có một AC cố ý fail. Bằng chứng phải đúng, AC fail phải bị bắt |
| M4. End-to-end | Grill → spec → G1 → build → UAT → G2 → deliver, trên một yêu cầu thật nhỏ | Người dùng chỉ tham gia ở G1 và G2. Có báo cáo chi phí và số vòng |
| M5. Mở rộng | Adapter mobile và desktop; vòng học; observer giao thức | Dự án mẫu cho mỗi adapter; chỉ số outcome ở §11 có số liệu thật |

## 13. Rủi ro

| Rủi ro | Giảm thiểu |
|---|---|
| Gate do hook không phải tường cứng (sau khoảng 12 lần, session vẫn kết thúc) | Escalate tường minh; Paseo kiểm lại ở `agent.turn.after`; G2 là chốt chặn cuối |
| Prompt SLP có thể không thay đổi hành vi thật (chính codex-room-setup thừa nhận) | Enforce bằng tool, hook và schema; đo outcome ở M4 |
| Context phình vì pstack có nhiều skill dài | Mỗi vai chỉ nạp skill của vai đó; principle nạp qua index |
| Paseo thay đổi nhanh (0.8 → 0.19) | Khai `requirements.paseo` cụ thể; chỉ dùng API công khai; lõi không phụ thuộc Paseo |
| Mất cross-vendor review khi fork pstack | Tuỳ chọn thêm provider khác trong Paseo cho seat reviewer |
| Chính sách permission quá rộng thì nguy hiểm, quá hẹp thì agent đứng chờ | Allowlist theo vai, log mọi quyết định, ngoài policy thì escalate. Không bao giờ bật bypass toàn bộ |
| Chi phí nhiều agent chạy song song | Ngân sách ghi trong brief; badge hiển thị chi phí; andon |

## 14. Cần người dùng xác nhận

1. Cho phép bật `pluginsEnabled` trên daemon Paseo local khi tới M0/M2. Plugin không có sandbox, chạy với toàn quyền trên máy.
2. Tên plugin `asdlc` và `asdlc-paseo` có ổn không.
3. Mặc định model theo vai (§9.1) và trần chi phí cho mỗi feature.
4. Ngưỡng đường tắt ở §6.4.

## 15. Cập nhật sau lần build đầu (v0.1.0)

Những điều sau là quyết định mới hoặc bổ sung so với các mục ở trên. Kết quả kiểm chứng nằm trong bộ eval ở `plugins/asdlc/evals`.

- **Worktree và commit theo task.** Peer làm code chạy trong worktree và branch riêng: ở native mode qua `isolation: "worktree"`, ở Paseo qua `--new-workspace worktree`. Mỗi brief là một commit có tiền tố là brief id, và handoff phải ghi SHA của commit đó. `handoff submit` từ chối SHA không phải commit, và từ chối khi các path của handoff còn thay đổi chưa commit. Lead merge từng brief bằng `--no-ff`. Record (`.asdlc/`, `docs/handoffs/`, `docs/uat/`) luôn nằm ở checkout chính, CLI tìm được nó từ bất kỳ worktree nào.
- **Epic brief.** Supervisor ghi brief của Lead với `"id": "epic"` và kèm `write_scope` của epic. Brief cho Peer phải nằm gọn trong scope đó. Việc ngoài epic thì Lead gửi lên Supervisor dưới dạng DEPENDENCY_REQUEST.
- **Claim.** Ở native mode, Lead và Peer chạy `brief claim` để gắn `agent_id` của mình với brief, nhờ đó hook biết được scope.
- **CLI trong dự án.** Hook SessionStart cài CLI vào `.asdlc/bin/asdlc`, vì Bash của agent có thể bị sandbox chặn không cho chạy file trong thư mục plugin. Các đường dẫn `.asdlc/bin`, `.asdlc/lib` và `.asdlc/templates` bị khoá, agent không sửa được.
- **`asdlc init`** sẽ `git init` nếu thư mục chưa phải repo, rồi commit `asdlc: init`.
- **Lệnh đặc quyền gắn với vai** (`evidence record`, `accept`, `handoff decide`, `phase set`, `brief write`, `brief claim`). Hook PreToolUse đọc `agent_type` rồi gắn vai thật của người gọi vào lệnh. Người gọi tự khai `ASDLC_ROLE=` thì bị từ chối.

## 16. Cập nhật vòng hai (v0.1.0)

- **Video demo UAT có khung đỏ.** Khi chạy UAT cho web, mỗi thao tác của verifier là một bước được ghi lại:
  - Chụp một ảnh trước, có khung đỏ quanh đúng phần tử sắp tác động, vẽ bằng ffmpeg `drawbox`.
  - Chụp một ảnh sau để thấy kết quả.
  - Ghép tất cả thành `demo.mp4`, kèm phụ đề `demo.srt`.

  Với mobile và desktop, verifier tự chụp màn hình rồi thêm vào bằng `--box`. Video được đính kèm làm bằng chứng cho từng AC, và Supervisor trình nó đầu tiên ở G2. Nếu môi trường không có trình duyệt, thiết bị hay simulator thì kết quả là INCONCLUSIVE, không bao giờ là VERIFIED.
- **Observer.** `asdlc observe` kiểm các lỗi giao thức mà code tự xác định được. Thêm `--judge` thì một LLM trả lời thêm các câu hỏi về ngữ nghĩa và chỉ cảnh báo khi chắc chắn. Supervisor chạy nó sau mỗi báo cáo của Lead. Ở runtime Paseo, plugin tự chạy và gửi kết quả cho Supervisor.
- **Vòng học.** `asdlc learn` gom các tín hiệu thất bại và ghi bài học vào AGENTS.md, tối đa 12 bài mỗi mục. Supervisor chạy nó khi bàn giao, hoặc khi có từ 3 tín hiệu mới trở lên.
- **Agent không còn giới hạn `tools:`.** Mọi agent dùng được mọi tool, còn ranh giới quyền do hook đảm nhận.

## 17. Cập nhật vòng ba (v0.2.1)

- **Video demo UAT là bản quay thật.** Với web, verifier quay cả phiên ở 1920x1080 bằng agent-browser, có con trỏ kiểu macOS. Trước mỗi thao tác, chuột thật di chuyển tới phần tử. Khi `video stop`, mỗi bước giữ nguyên đoạn quay thật, còn mọi khoảng chờ giữa các bước (lúc agent suy nghĩ) bị rút về đúng 1,5 giây, nên nhịp video không phụ thuộc thời gian agent nghĩ. Mỗi bước có khung đỏ và nhãn "n · việc cần làm"; nhãn đặt ở phía trống nhất quanh khung, dựa trên chính khung hình, để không che chữ. Không còn `demo.srt`. Mobile và desktop vẫn dùng một ảnh có khung đỏ cho mỗi bước.
- **Model và effort chọn theo việc** (xem §9.1). Paseo truyền qua `--model` và `--thinking`, native qua `model` và `effort`.
- **Sidebar Paseo.** Trạng thái nằm cạnh tên project, ví dụ "todo-app  demo ready". Mỗi agent hiện model, effort, thời gian chạy và tổng token; tổng token tăng theo thời gian thực dưới dạng ước lượng `~` khi lượt đang chạy. Bỏ mục "Needs you", dòng feature và chữ "view".
- **Plugin Paseo chắc hơn.** Một hàm duy nhất quyết định role của agent. Usage được ghi tuần tự theo từng agent và gắn đúng lượt. Các hook của server có test chạy trên Paseo giả, bám theo luật runtime: `open.before` không được đổi metadata.

## 18. Cập nhật vòng bốn (v0.3.0): fork pstack và repository-harness, điều phối theo SLP

- **Fork toàn bộ thay cho vendor từng phần.** Trước đây asdlc chỉ lấy các skill lá của pstack và ý tưởng của repository-harness; phần điều phối của pstack (poteto-mode, playbook, worker.md, swarm, arena, interrogate) không được lấy, dù §10 cũ ghi là có. Nay cả hai được copy nguyên vẹn (kiểm sha256 từng file), rồi sửa trong các commit riêng để đọc được diff.
- **pstack là lõi, SLP là cách điều phối.** poteto-mode là engine của Lead: Lead chọn một trong 22 playbook, còn các bước của skill Lead giữ quyền hạn và hồ sơ. Mọi việc giao đi là một Peer có brief (mục tiêu, ràng buộc bắt buộc, thiết kế hiện tại có thể phản biện), không phải subagent tạm. `worker.md` thành hợp đồng Peer: chỉ sở hữu write scope của mình, phản biện là quyền khi có bằng chứng chứ không phải nghĩa vụ, handoff phải tự đứng được. `poteto-agent` bị bỏ, thay bằng `asdlc:peer`. Reviewer là các ghế của interrogate.
- **repository-harness là hệ thống hồ sơ.** `asdlc init` cài bộ docs của harness (không ghi đè file dự án đã có). Plan của mỗi epic là template exec-plan ở `docs/plans/active/<epic>.md`, là shared state của Lead; nhật ký quyết định của show-me-your-work được commit cạnh nó.
- **Supervisor** đặt heartbeat Paseo làm nhịp kiểm tra (lấy từ autopilot-full), dùng ketchup để cập nhật cho người dùng, đặt phase `spec` lúc trình G1 (thông báo G1 của Paseo trước đây không bao giờ bật).
- **Sửa guard:** Peer, Lead, Supervisor được ghi `.asdlc/tmp/`; trước đây Peer bị chặn khi ghi file handoff của chính mình.
- **Chưa làm:** chưa chạy lại eval với cấu trúc mới; các skill chỉ dùng được trên Cursor (make-bot-ui, poteto-help, bước create-skill của automate-me) được giữ nhưng không dùng; budget và andon vẫn chỉ là chữ.

