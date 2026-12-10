// Each row is a single message in Simplified Chinese, English and Japanese.
const rows = `library|主播库|Host library|配信者ライブラリ
portalTitle|数字人直播工作空间|Digital host workspace|デジタル配信ワークスペース
portalIntro|选择工作身份，体验从准备主播到开播前检查的完整流程。|Choose a workspace to prepare a host, review footage or check a show before going live.|利用する画面を選んで、配信者の準備から素材審査、配信前チェックまで体験できます。
portalWeb|客户工作台|Customer workspace|顧客ワークスペース
portalAdmin|运营管理后台|Operations console|運営管理コンソール
portalWebHint|管理专属主播、搭配声音，为直播准备商品片段。|Manage your hosts, pair voices and prepare product clips for a show.|自社の配信者と音声を選び、商品ごとのクリップを準備します。
portalAdminHint|审核客户素材、管理公共主播，跟进训练异常。|Review customer footage, maintain public hosts and resolve training issues.|顧客の素材を審査し、公開配信者と学習エラーを管理します。
portalLanguage|界面语言|Interface language|表示言語
portalData|演示操作仅保存在当前浏览器。|Demo changes are saved in this browser.|デモの操作内容はこのブラウザに保存されます。
filterMore|更多筛选|More filters|詳細フィルター
allHosts|全部主播|All hosts|すべての配信者
inProgress|审核或训练中|In review or training|審査・学習中
needsChanges|需修改或失败|Needs attention|修正が必要
inactive|已停用或禁用|Inactive|停止中
openClips|管理片段|Manage clips|クリップを管理
viewClips|查看全部片段|View all clips|クリップ一覧
rejectionsResolved|已处理本批驳回片段。重新提交时，已通过的片段可免审。|Rejected clips have been addressed. Approved clips keep their review when you resubmit.|差し戻しクリップへの対応が完了しました。再提出時に承認済みクリップの再審査は不要です。
reviewResult|查看审核结果|View review result|審査結果を確認
inspectProgress|查看进度|View progress|進捗を確認
inspectBlock|查看原因|View reason|理由を確認
emptyLibrary|还没有复刻主播|No cloned hosts yet|複製配信者はまだいません
firstUpload|先上传一段主视频|Start with a main video|メイン動画を追加
firstUploadHint|上传至少一条 {n} 秒的真人讲品视频，即可提交首次训练。|Upload one presenter video of at least {n} seconds to submit your first training batch.|初回学習の申請には、{n} 秒以上の商品紹介動画を1本アップロードしてください。
missingFallback|尚未设置通用片段|No fallback selected|共通クリップ未設定
mainReady|这条视频已满足初训要求，训练成功后将成为默认通用片段。|This video qualifies for initial training and will become the fallback clip when training succeeds.|この動画で初回学習を申請できます。学習が完了すると既定の共通クリップになります。
chooseBackdrop|直播间需要更换背景吗？|Will you change the background during shows?|配信の背景を変更しますか？
keepSceneHelp|使用原视频的拍摄场景，请保持各片段背景一致。|Use the recorded setting. All clips should share the same background.|動画の撮影背景を使います。各クリップの撮影背景を統一してください。
useGreenHelp|所有片段使用纯色绿幕拍摄，运营人员会协助处理边缘。|Film every clip on a green screen. The review team will refine the edges.|全クリップを単色のグリーンバックで撮影してください。輪郭は運営が調整します。
asrHelp|识别的讲解词可用于编写商品脚本。识别失败时仍可训练主播。|Use the transcript in product scripts. Host training continues if transcription fails.|抽出した文章は商品台本に使えます。文字起こしに失敗しても配信者の学習は続行します。
pickHostHint|选择一位主播，查看形象并搭配声音。|Choose a host to preview their appearance and pair a voice.|配信者を選んで、映像を確認し音声を組み合わせてください。
pickHostTitle|预览所选主播|Selected host preview|選択した配信者のプレビュー
noHosts|当前组织暂无可选主播|No hosts available to this organization|この組織で選べる配信者はいません
showSetup|本场配置|Show setup|今回の配信設定
productClips|商品与讲解片段|Products and clips|商品と紹介クリップ
pendingCount|还有 {n} 条片段待审|{n} clips awaiting review|未審査のクリップ {n} 件
reviewClips|片段审核|Clip review|クリップ審査
onlyPending|仅看待审|Show pending clips|未審査のみ
reviewedCount|已审 {n} / {total}|Reviewed {n} of {total}|審査済み {n} / {total}
rejectedOnly|仅看驳回片段|Show rejected clips|差し戻しのみ
draftCost|创建时保存为草稿，首次提交训练占用 1 个名额。|Creation saves a draft. One slot is used when you submit initial training.|作成時は下書きとして保存し、初回学習の提出時に1枠を使用します。
mine|我的复刻主播|My cloned hosts|自社の複製配信者
public|公共主播库|Public hosts|公開配信者
reviewDesk|复刻主播审核|Clone review|複製配信者の審査
settings|资产与标签配置|Assets and tags|アセットとタグの設定
styles|形象风格|Host styles|配信者スタイル
categories|适用类目|Product categories|商品カテゴリー
limits|复刻主播默认限额|Default clone limits|複製配信者の既定上限
override|复刻主播限额配置|Customer clone limits|顧客別の複製上限
inherit|沿用系统默认|Use system defaults|システム既定値を使用
custom|自定义覆盖|Override defaults|個別に設定
upload|最大上传片段数|Maximum uploaded clips|アップロード上限数
train|累计最多训练片段数|Maximum trained clips|累計学習クリップ上限
fileGB|单文件上限（GB）|Maximum file size (GB)|単一ファイル上限（GB）
totalGB|总存储上限（GB）|Storage limit (GB)|総容量上限（GB）
mainSeconds|主视频最短时长（秒）|Minimum main video (seconds)|メイン動画の最短秒数
memberPermissions|成员主播管理权限|Member host management permissions|メンバーの配信者管理権限
saveLimits|保存复刻限额|Save clone limits|複製上限を保存
limitReason|限额调整原因|Reason for changing limits|上限変更の理由
save|保存|Save|保存
reason|原因|Reason|理由
renameClip|重命名片段|Rename clip|クリップ名を変更
liveClip|正在直播的场次使用了该片段，暂不能删除|This clip is used by an active show|配信中に使用されているクリップは削除できません
start|截取起点（秒）|Trim start (seconds)|開始位置（秒）
end|截取终点（秒）|Trim end (seconds)|終了位置（秒）
reasonRequired|请填写有效原因|Enter a reason within the length limit|制限内の長さで理由を入力してください
stepSelect|选片|Clips|クリップ
stepSetup|拍摄设置|Setup|撮影設定
stepConsent|确认授权|Consent|許諾
selectedCount|已选择 {n} 条片段|{n} clips selected|選択中のクリップ {n} 件
clearSelection|取消全选|Clear selection|選択を解除
selectionChanged|部分已选片段已变化，请确认剩余片段。|Some selected clips changed. Review the remaining clips.|選択したクリップの一部が変更されました。残りのクリップを確認してください。
reviewRemaining|确认剩余片段|Confirm remaining clips|残りのクリップを確認
checkSelection|片段或限额已变化，请回到选片步骤核对。|Clips or limits changed. Return to clip selection to review.|クリップまたは上限が変更されました。選択画面で確認してください。
submitting|正在提交…|Submitting…|送信中…
discardWizard|放弃本次提训填写？|Discard this training draft?|今回の学習申請の入力を破棄しますか？
discardWizardHint|已上传的视频会保留。|Your uploaded clips will stay in the workspace.|アップロード済みの動画は保持されます。
draftChanged|其他窗口已更新这些设置。你的输入已保留。|These settings changed in another window. Your draft is still here.|別の画面で設定が変更されました。入力内容は保持されています。
loadLatest|载入最新设置|Load latest settings|最新の設定を読み込む
limitRange|上传数为 1–1000，训练数不能超过上传数。单文件 0.1–5 GB，总容量 1–500 GB，主视频 60–600 秒。|Allow 1–1,000 uploads, with no more trained clips than uploads. Use 0.1–5 GB per file, 1–500 GB total, and 60–600 seconds for the main video.|アップロードは1～1000件、学習数はその範囲内です。単一ファイルは0.1～5 GB、総容量は1～500 GB、メイン動画は60～600秒です。
clearFilters|清除筛选|Clear filters|絞り込みを解除
readFiles|正在读取视频 {done} / {total}|Reading videos · {done} of {total}|動画を読み込み中 {done} / {total}
playPosition|试看位置|Preview position|プレビュー位置
saved|已保存|Saved|保存しました
stale|数据已更新，请重新打开|Data changed. Reopen to use the latest version.|データが更新されました。開き直してください
invalid|请检查必填项和取值范围|Check required fields and ranges|必須項目と範囲を確認してください
denied|当前身份没有此权限|Your account lacks this permission|この操作を行う権限がありません
saveFailed|本地保存失败|Could not save locally|ローカル保存に失敗しました
selfReview|不能审核本人提交的申请|You cannot review your own submission|自分が提出した申請は審査できません
privileged|超管特权审核|Super admin self-review|特権管理者による自己審査
noSlots|复刻名额不足，请在资源管理中补充|No clone slots left. Grant slots in Resources.|複製枠がありません。リソース管理で追加してください
shortMain|需选中达到最小时长的主视频|Select a main video meeting the minimum duration|最短時間を満たすメイン動画を選んでください
consentRequired|请确认肖像授权|Portrait authorization is required|肖像権の許諾を確認してください
fixClips|请先处理本批待审或驳回片段|Resolve pending or rejected clips first|未審査・差し戻しクリップを先に処理してください
uploadBusy|该主播有视频正在上传，请稍后再试|An upload is in progress for this host|動画アップロード中です。完了後に再試行してください
uploadLimit|超出上传数或总容量上限|Upload count or storage limit exceeded|アップロード数または容量の上限超過
trainLimit|超过累计训练片段上限|Trained clip limit exceeded|累計学習クリップ数の上限超過
invalidMedia|请使用大小合规的 1080×1920 或 1920×1080 MP4|Use a size-compliant 1080×1920 or 1920×1080 MP4|容量制限内の 1080×1920 または 1920×1080 の MP4 を使用してください
duplicateFile|存在重名文件|Duplicate file name|ファイル名が重複しています
invalidPhoto|请上传 100 MB 以内的 JPG 或 PNG 正脸照|Choose a JPG or PNG face photo up to 100 MB|100 MB 以下の正面顔の JPG / PNG を選択してください
languageRequired|请选择已启用的语种|Choose an enabled language|有効な言語を選択してください
invalidName|请检查名称长度及组织内重名|Check the name length and duplicates in this organization|名前の長さと組織内の重複を確認してください
copyBlocked|仅空闲且有可用片段的未禁用主播可复制|Only idle hosts with usable clips can be copied. Platform blocks prevent copying.|使用可能なクリップを持つ待機中の配信者のみ複製できます。強制停止中は複製できません
busy|当前状态不允许此操作|This action is unavailable in the current state|現在の状態では操作できません
locked|训练基线已锁定|Training baseline locked|学習基準はロックされています
lockedMain|主视频已锁定。可更换通用片段|The main video is locked. You can change the fallback clip.|メイン動画はロック中です。共通クリップは変更できます
protectCommon|请先更换默认通用片段|Choose another fallback clip first|先に既定の共通クリップを変更してください
busyLip|训练中的主播暂不能切换口型|Lip mode is locked during training|学習中は口形を変更できません
lipNextShowHint|当前主播正在直播，本次切换口型将从下一场开播生效，不影响在播场次。|This host is currently live. The new lip mode will take effect from the next broadcast without interrupting active shows.|配信中のため、今回の口形切替は次回の配信から反映され、現在の配信には影響しません。
nextTodo|下一条待办|Next pending item|次の審査へ
noMoreTodo|暂无其他待办|No more pending items|他の審査待ちはありません
stageOneHint|阶段一（新建并提训）：只需填写训练必需项；画幅与背景类型由主视频及训练参数自动派生，封面、试看与推荐标签待训练完成后在编辑页补齐。|Stage 1 (Create & Train): Fill only training essentials. Orientation and background are auto-derived; cover, preview and tags are completed after training.|ステップ1（新規作成・学習開始）：学習に必要な項目のみ入力します。画面向きと背景は自動判定され、カバーやタグは学習完了後に設定します。
stageTwoHint|阶段二（编辑与上架）：公共主播统一使用固定艺名（不设多语言文本框），补齐封面与 1 条试看视频及推荐标签后即可上架。|Stage 2 (Edit & Publish): Public hosts use one fixed stage name. Add a cover, one preview video and structured tags to publish.|ステップ2（編集・公開）：公開配信者は固定の芸名を使用します。カバー・プレビュー動画1本・タグを設定して公開します。
legacyScriptHint|老版本历史模型由后台脚本一次性迁移，界面不再提供手工录入模型 ID 入口。|Legacy provider models are migrated by script; manual model ID entry is removed from the console.|旧バージョンのモデルはスクリプトで移行されるため、手動のモデル ID 入力は廃止しました。
autoDerived|自动派生|Auto-derived|自動判定
stageName|主播艺名（固定，全语言统一）|Stage name (fixed across languages)|配信者名（全言語共通）
internalOpsNote|内部运营备注（仅后台可见）|Internal ops notes (admin only)|社内運用メモ（管理画面のみ）
singlePreviewHint|公共主播仅需上传 1 条代表性试看视频（无需按语种预渲染多份）。|Upload one representative preview video (no per-language pre-renders needed).|代表的なプレビュー動画を1本アップロードします（言語別の事前生成は不要です）。
framingMetaLabel|景别与人像框（模板预留）|Framing & portrait box (template reserved)|構図・人物枠（テンプレート予約）
framingReservedNote|用于后续直播模板自动避让贴片；人像框坐标默认由识别服务回填，当前无需手动框选。|Reserved for automatic overlay placement in templates; bounding box is auto-populated by detection.|将来のテンプレート配置用に予約されています。座標は自動認識で補完されるため手動調整は不要です。
full_body|全身|Full body|全身
half_body|半身|Half body|上半身
closeup|近景|Close-up|クローズアップ
hoverPreviewHint|悬停静默预览 · 点击播放试看|Hover for motion preview · Click to watch|ホバーで動きを確認・クリックで再生
studioMultilingualPreviewHint|此处展示默认形象试看；需试听多语言声音与口型效果，请进入直播间搭配声音后预览。|Showing default host preview. Pair a voice in Studio to preview multilingual speech.|既定の映像プレビューです。多言語音声と合わせた確認はスタジオで音声を選択して行えます。
webhookAlert|飞书群机器人 Webhook 告警记录（模拟）|Feishu group bot webhook alerts (simulated)|Feishu グループボット Webhook 通知履歴（デモ）
unavailable|所选主播或片段不可用，请更换|Selected host or clip is unavailable. Choose another.|選択した配信者またはクリップを変更してください
waitTraining|可提前准备商品和话术，训练完成后才能开播|Prepare products and scripts now. Go live after training finishes.|商品と台本を準備できます。学習が完了するまで配信できません
checksFailed|请先完成全部提训检查|Complete all training checks first|学習前チェックを完了してください
publishRequirements|上架需要就绪主播、可用通用片段、封面及试看|Publishing requires a ready host, usable fallback, cover and preview|公開には準備完了の配信者・共通クリップ・表紙・プレビューが必要です
everPublished|曾上架的主播须保留历史记录|Previously published hosts must be retained|公開履歴のある配信者は削除できません
modelId|模型 ID 必填且不能重复（最多 128 字符）|Model IDs must be unique and 1–128 characters|モデル ID は一意の 1〜128 文字で入力してください
create|创建复刻主播|Create cloned host|複製配信者を作成
newPublic|新增公共主播|Add public host|公開配信者を追加
name|主播名称|Host name|配信者名
description|主播简介|Description|紹介
note|语言风格备注|Language and style notes|言語・スタイルのメモ
clips|视频片段|Video clips|動画クリップ
clipName|片段名称|Clip name|クリップ名
sceneNote|动作与场景备注|Action and scene notes|動作・シーンのメモ
preview|试看|Preview|プレビュー
main|训练主视频|Main training video|メイン学習動画
common|通用兜底片段|Fallback clip|共通クリップ
setCommon|设为通用片段|Set fallback|共通に設定
setMain|设为主视频|Set main video|メインに設定
edit|编辑|Edit|編集
rename|修改名称与备注|Rename and edit notes|名前とメモを変更
remove|删除片段|Delete clips|クリップを削除
delete|删除主播|Delete host|配信者を削除
copy|复制为新复刻主播|Copy as new host|新しい配信者として複製
copyHelp|继承已训片段和商品绑定。副本首次提交占用 1 个名额，删除原主播后仍可使用。|Trained clips and product links are copied independently. The first submission costs one slot.|学習済みクリップと商品紐付けを継承します。初回提出で 1 枠を使用し、元の削除後も利用できます。
copySuffix|副本|Copy|コピー
pin|更改主播置顶状态|Change host pin status|配信者のピン留め状態を変更
toggle|更改主播启用状态|Change host enablement|配信者の有効状態を変更
pinHost|置顶主播|Pin host|配信者をピン留め
unpinHost|取消置顶|Unpin host|ピン留めを解除
disableHost|停用主播|Disable host|配信者を停止
enableHost|重新启用主播|Re-enable host|配信者を再開
back|返回列表|Back to list|一覧に戻る
search|搜索|Search|検索
details|详情 / 管理片段|Manage clips|詳細・クリップ管理
more|更多操作|More actions|その他の操作
noResults|没有符合条件的记录|No matching records|一致する項目がありません
empty|上传一段达到最小时长的真人讲品视频，即可开始复刻。|Upload a presenter video meeting the minimum duration to start your clone.|最短時間を満たす商品紹介動画をアップロードして複製を開始できます。
slots|剩余复刻名额 {n}|{n} clone slots left|残り複製枠 {n}
usage|片段用量|Clip usage|クリップ使用量
storage|素材存储|Storage|素材ストレージ
trained|已训练|Trained|学習済み
uploaded|已上传|Uploaded|アップロード済み
expand|扩充中|Expanding|拡張中
draft|未提交|Draft|未提出
pending_review|待审核|Pending review|審査待ち
ready_to_train|审核通过，待提训|Ready to submit|審査済み・学習待ち
queued|排队中|Queued|キュー待ち
training|训练中|Training|学習中
needs_ops_attention|待运营处理|Needs attention|運営対応待ち
succeeded|训练成功|Training succeeded|学習成功
rejected|审核未通过|Rejected|差し戻し
failed|失败|Failed|失敗
canceled|已取消|Canceled|取消済み
withdrawn|已撤回|Withdrawn|取下げ済み
disabled|客户已停用|Disabled by customer|顧客による停止
blocked|平台已禁用|Blocked by platform|プラットフォームによる停止
ready|就绪|Ready|利用可能
pending|待处理|Pending|処理待ち
approved|审核通过|Approved|承認済み
unpublished|未上架|Unpublished|未公開
published|已上架|Published|公開中
offline|已下架|Offline|公開停止
single|单片段|Single clip|単一クリップ
multi|多片段|Multiple clips|複数クリップ
mode|片段模式|Clip mode|クリップ構成
gender|性别|Gender|性別
female|女|Female|女性
male|男|Male|男性
orientation|画幅|Orientation|画面の向き
portrait|竖屏 9:16|Portrait 9:16|縦 9:16
landscape|横屏 16:9|Landscape 16:9|横 16:9
background|背景|Background|背景
fixed|固定实景|Fixed scene|固定背景
transparent|可换背景|Replaceable background|背景変更可
region|国家 / 地区|Market|国・地域
state|状态|Status|状態
publishState|上架状态|Publication|公開状態
audience|可见范围|Audience|公開範囲
allCustomers|全部客户|All customers|全顧客
limited|指定客户与客户组|Selected customers and groups|指定顧客・グループ
voice|搭配声音|Paired voice|推奨音声
voiceOffline|默认声音已下架，请重绑|Default voice is offline. Rebind it.|既定音声は公開停止中です。再設定してください
voiceOk|声音正常|Voice available|音声利用可
weight|排序权重|Sort weight|表示優先度
updated|更新时间|Updated|更新日時
action|操作|Actions|操作
publish|上架|Publish|公開
takeOffline|下架|Take offline|公開停止
lip|切换口型|Switch lip mode|口形を切替
commonLip|通用口型|Universal lip mode|汎用口形
specificLip|专属口型|Dedicated lip mode|専用口形
upgrade|升级为多片段|Upgrade to multiple clips|複数クリップに拡張
append|追加扩充片段|Add expansion clips|クリップを追加学習
retry|仅重试失败子批次|Retry failed jobs only|失敗したサブジョブのみ再試行
method|入库方式|Source|登録方法
model|录入已有模型|Register existing models|既存モデルを登録
video|上传视频自训|Train from video|動画から学習
providerId|商汤模型 / 资源 ID|SenseTime model / resource ID|SenseTime モデル・リソース ID
taskId|商汤任务 ID|SenseTime task ID|SenseTime タスク ID
importTask|按任务拉取片段|Import task clips|タスクから取得
addClip|添加片段|Add clip|クリップ追加
cover|封面图|Cover image|カバー画像
previewFile|试看视频|Preview video|プレビュー動画
sampleCover|使用示例封面和试看|Use sample cover and preview|サンプル表紙・動画を使用
uploadFiles|上传视频片段|Upload video clips|動画クリップをアップロード
drop|拖入 MP4 或选择文件|Drop MP4s or choose files|MP4 をドロップまたは選択
sampleMain|示例主视频 · 185 秒|Sample main · 185 s|サンプルメイン・185秒
sampleShort|不合格示例 · 120 秒|Short sample · 120 s|短いサンプル・120秒
sampleSku|按 SKU 命名的讲品片段|Product clips named by SKU|SKU 名の商品クリップ
sample55|批量示例 · 55 条|Sample batch · 55 clips|一括サンプル・55本
params|训练参数|Training parameters|学習パラメーター
scene|保留原实景背景|Keep the original scene|元の背景を維持
green|绿幕抠图调参|Green-screen keying|クロマキー調整
mask|使用蒙版视频|Use mask videos|マスク動画を使用
retain|背景保留程度|Background retention|背景保持
blur|边缘平滑度|Edge smoothing|エッジ平滑化
balance|色彩平衡|Color balance|色バランス
spill|溢色抑制|Spill suppression|色かぶり抑制
color|绿 / 蓝幕采样色|Key sample color|キーのサンプル色
testGreen|测试抠绿预览|Preview chroma key|クロマキープレビュー
maskPreview|预览蒙版|Preview mask|マスクを確認
source|原始画面|Source frame|元の映像
result|模拟效果|Simulated result|シミュレーション結果
masks|按文件名匹配蒙版|Match masks by filename|同名マスクを照合
sampleMask|示例蒙版（含未匹配项）|Sample masks with mismatch|不一致を含むサンプル
matched|已匹配|Matched|一致
missing|未匹配|Unmatched|未一致
multiFace|视频里偶尔出现其他人|Other people appear in the video|動画に他の人物が映る
photo|主播正脸照|Presenter face photo|配信者の正面写真
samplePhoto|使用示例照片|Use sample photo|サンプル写真を使用
sound|原声|Original sound|原音
play|播放|Play|再生
pause|暂停|Pause|一時停止
debug|模拟训练结果|Simulated outcome|学習結果シミュレーション
normal|正常完成|Complete normally|正常終了
timeout|第 2 子批次异常（单批时第 1 批）|Second job times out (first for single jobs)|第2ジョブが異常（単一の場合は第1）
asrError|视频成功，话术提取失败|Video succeeds, transcript fails|動画成功・文字起こし失敗
fatal|不可恢复失败|Unrecoverable failure|回復不能な失敗
todo|审核与异常处理|Review and exceptions|審査と異常対応
register|全部客户复刻主播|All customer clones|全顧客の複製配信者
batch|训练批次|Training batch|学習バッチ
initial|初训|Initial training|初回学習
extension|扩充训练|Expansion|追加学習
customer|客户组织|Customer|顧客組織
agency|合作代理商|Agency|代理店
author|提交人|Submitted by|提出者
confirmTime|肖像权授权确认|Portrait consent recorded|肖像権許諾記録
held|已占用 1 名额|One slot reserved|1 枠確保済み
returned|名额已退还|Slot returned|枠返却済み
expired|占用名额已到期，余额未增加|Reserved slot expired. Balance unchanged.|確保枠が期限切れのため残高への加算はありません
settled|名额已核销|Slot consumed|枠消費済み
none|无|None|なし
review|审片|Review clips|クリップ審査
approve|通过|Approve|承認
reject|驳回|Reject|差し戻し
reviewPosition|片段 {n} / {total}|Clip {n} of {total}|クリップ {n} / {total}
previousClip|上一条|Previous clip|前のクリップ
playNextClip|播放下一条|Play next clip|次のクリップを再生
continuousPlayback|连续播放|Play continuously|連続再生
approveNextClip|通过并进入下一条|Approve and review next|承認して次を審査
approveLastClip|通过并完成|Approve and finish|承認して終了
reasonForCustomer|请填写客户可见的驳回原因（1–500 字）。|Enter a reason the customer can see (1–500 characters).|お客様に表示する差し戻し理由を1〜500文字で入力してください。
blurReason|画面模糊，请重新拍摄|Image is blurry. Please reshoot.|映像が不鮮明です。再撮影してください
return|完成审核并退回修改|Finish review and return|審査完了・修正を依頼
trainNow|提交商汤训练|Submit to SenseTime|SenseTime 学習に提出
cancel|取消训练|Cancel training|学習を取り消す
fail|确认最终失败|Confirm final failure|最終失敗として確定
block|平台强制禁用|Block host|配信者を強制停止
unblock|解除禁用|Lift platform block|強制停止を解除
impact|关联 {total} 场直播，其中 {live} 场正在播。正在直播的场次将继续。|Used in {total} shows, including {live} live. Active shows will continue.|関連配信 {total} 件、配信中 {live} 件。配信中の番組は継続します。
history|历史批次|Batch history|バッチ履歴
jobs|物理子批次|Physical jobs|物理サブジョブ
jobCount|预计拆成 {n} 个物理子批次|Will submit {n} physical jobs|{n} 個のサブジョブに分割します
attempts|尝试次数|Attempts|試行回数
checks|提训前 8 项必检|Eight pre-training checks|学習前の8項目チェック
check0|所有片段均已审核通过|Approve every clip|全クリップ承認
check1|确认主播性别|Confirm gender|性別の確認
check2|指定合规主视频或继承锁定基线|Valid main video or inherited baseline|メイン動画または既存基準の確認
check3|绿幕五项参数合法|Valid keying parameters|クロマキー5項目の確認
check4|每条视频匹配唯一同名蒙版|Unique matching mask per clip|各クリップに同名マスクを照合
check5|多人脸识别照有效|Valid face reference|顔参照画像の確認
check6|名额与累计可训练片段数合规|Slot and clip limits satisfied|枠と累計クリップ上限の確認
check7|没有其他进行中的批次|No other active batch|他に進行中のバッチなし
confirm|确认|Confirm|確認
close|关闭|Close|閉じる
all|全部|All|すべて
selectAll|全选|Select all|すべて選択
filters|筛选|Filters|絞り込み
readOnly|只读|Read only|読み取り専用
submit|提交审核|Submit for review|審査に提出
resubmit|重新提交审核|Resubmit|再提出
withdraw|撤回本次审核|Withdraw submission|提出を取り下げ
replace|替换视频|Replace video|動画を差し替え
matchSku|按文件名自动匹配 SKU|Match filenames to SKUs|ファイル名から SKU を照合
bind|关联商品库商品|Link catalogue products|商品を紐付け
bound|已绑商品|Linked products|商品紐付け済み
unbound|未绑商品|Unlinked|商品未設定
retryAsr|重新提取话术|Retry transcript|文字起こしを再試行
asr|顺带提取原视频讲解话术|Extract the original sales script|動画の商品説明を文字起こし
language|原视频语种|Video language|動画の言語
extracting|话术提取中|Transcribing|文字起こし中
done|话术已提取|Transcript ready|文字起こし完了
error|提取失败|Transcription failed|文字起こし失敗
copyText|复制话术|Copy transcript|台本をコピー
wizard|提交训练|Submit training|学習を申請
step1|确认本次提交片段|Select clips|提出するクリップを確認
step2|确认拍摄环境|Confirm filming setup|撮影環境を確認
step3|授权与名额核对|Consent and slot usage|許諾と使用枠を確認
next|下一步|Next|次へ
previous|上一步|Previous|戻る
legal|我确认已获得出镜主播本人的合法授权，允许用于本平台的 AI 数字人复刻与直播使用。|I have the presenter's permission to use these videos for AI host cloning and live broadcasts.|出演者本人から、AI 配信者の複製およびライブ配信に使用する許諾を得ています。
initialCost|本次初训占用 1 个名额，当前剩余 {n} 个。|Initial training uses one slot. {n} available.|初回学習に 1 枠使用します。残り {n} 枠。
expandCost|扩充不额外扣名额，累计训练 {n} / {max} 条。|No extra slot required. Trained clips after submission: {n} / {max}.|追加枠は不要です。提出後の学習数 {n} / {max}。
mainHint|首次复刻至少需要 1 条时长 ≥ {n} 秒的视频。仅提交主视频即可完成初训。|Select at least one video of {n} seconds or longer. The main video alone is sufficient.|初回は {n} 秒以上の動画が1本必要です。メイン動画だけでも学習できます。
skipReview|所选片段均已通过，重提后直接待提训。|All selected clips are approved. Resubmission skips review.|選択したクリップは承認済みのため、再審査を省略します。
rejection|本批 {n} 条驳回，{m} 条已通过免重审。请删改驳回项后重提。|{n} clips rejected. {m} approvals retained. Remove or replace rejected clips and resubmit.|差し戻し {n} 件、承認済み {m} 件。対象動画を削除・修正して再提出してください。
favorites|仅看已收藏|Favorites only|お気に入りのみ
star|收藏 / 取消收藏|Toggle favorite|お気に入りを切替
studio|选主播与播前检查|Studio preflight simulator|配信前チェック
selectHost|选择主播|Select a host|配信者を選択
changeHost|切换主播将清空本场片段映射，确认切换？|Switch hosts and clear this show's clip selections?|配信者を切り替えて今回のクリップ設定を消去しますか？
changeBg|更换背景|Replace background|背景を変更
mismatch|主播与声音性别不同，仍可继续|Voice and host genders differ. You can continue.|音声と配信者の性別が異なります。続行できます
recommendedVoice|推荐搭配声音|Recommended voice|推奨の組み合わせ
recommend|切回推荐搭配|Use recommended voice|推奨音声に戻す
preflight|模拟开播检查|Run preflight|配信前チェックを実行
passed|校验通过，可以开播|Checks passed. Ready to go live.|チェックに合格しました。配信できます
fallback|使用通用兜底片段|Use fallback clip|共通クリップを使用
rotateClips|轮播已绑定片段|Rotate linked clips|紐付いたクリップを順番に再生
previewBackground|预览场景背景|Preview scene background|シーン背景でプレビュー
syncMap|保存为组织默认映射|Save organization mapping|組織の既定設定に保存
script|本场话术|Show script|配信台本
progress|训练进度|Training progress|学習進捗
noticeRejected|{name} 有 {count} 条片段被驳回，请查看原因。|{count} clips rejected for {name}. Review the reasons.|{name} の {count} 件のクリップが差し戻されました。
noticeSuccess|{name} 已完成 {count} 条片段训练。|{count} clips are ready for {name}.|{name} の {count} 件のクリップの学習が完了しました。
noticeFailed|{name} 的本次训练失败或已取消，请查看批次详情。|Training for {name} failed or was canceled. Open the batch for details.|{name} の学習が失敗または取り消されました。詳細を確認してください。
noticeBlocked|{name} 已被平台强制禁用。|{name} was blocked by the platform.|{name} は強制停止されました。
noticeUnblocked|{name} 的平台禁用已解除。|The platform block on {name} has been lifted.|{name} の強制停止が解除されました。
config|训练配置|Training settings|学習設定
clipEdit|编辑片段|Edit clip|クリップ編集
clipOffline|单条下架|Take clip offline|クリップの公開停止
clipOnline|单条上架|Restore clip|クリップを再公開
removeClip|删除片段|Delete clip|クリップを削除
alert|内部运营告警（模拟）|Operations alerts (simulated)|運営通知（シミュレーション）
startDate|起始日期|Start date|開始日
endDate|结束日期|End date|終了日
apply|应用参数|Apply parameters|設定を適用
submitted|已提交审核，预计 1～2 个工作日内完成|Submitted. Review usually takes 1–2 business days.|審査に提出しました。通常1〜2営業日で完了します
clipCount|可用 {n} / 共 {total} 条|{n} ready / {total} total|使用可能 {n} / 全 {total} 件
`
  .trim()
  .split("\n")
  .map((line) => line.split("|"));
export function anchorMessages(locale: string): Record<string, string> {
  const index = locale === "en-US" ? 2 : locale === "ja-JP" ? 3 : 1;
  return Object.fromEntries(rows.map((row) => [row[0]!, row[index]!]));
}
