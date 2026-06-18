# ステッピングモータ選定シミュレータの計算モデル

このシミュレータは、2相バイポーラのハイブリッドステッピングモータを対象にしたブラウザ内の簡易動的シミュレータです。SPICE、有限要素解析、メーカー速度トルク曲線の代替ではなく、モータ・ドライバ・電源・PPS・加速度・負荷条件を変えたときの「電流追従」「負荷角」「速度応答」「熱の一次目安」を比較するための平均値モデルです。

## 入力

- モータ: ステップ角、定格電流、巻線抵抗、巻線インダクタンス、ホールディングトルク、ロータ慣性、ディテントトルク、粘性
- ドライバIC: VM範囲、電流上限、実用電流目安、対応マイクロステップ、動作モード、decay/chopper、Rds(on)、熱抵抗目安
- 指令: PPS、加速度、計算時間、マイクロステップ
- 数値計算・表示: ソルバ精度、波形サンプル数
- 機械負荷: ギア比、効率、出力側慣性、出力側負荷トルク、出力側粘性摩擦

## モータプリセットの扱い

モータプリセットは、実型番を少数にし、資料確認しやすい Nidec KV42 系の2相バイポーラを中心に整理しています。その他は NEMA14/17/23/34 の代表値です。

NEMA代表値は特定型番ではありません。初期検討で「この寸法級ならだいたいこの程度」という比較をするための値であり、部品選定では実データシートの R、L、定格電流、保持トルク、ロータ慣性に置き換えます。

detentトルクと粘性係数は、動的応答を計算するための内部仮定です。代表値タブでは、公開値・代表値・内部仮定の違いを確認できます。

## 時間刻み

計算刻み `dt` は固定値ではなく、以下の制約から自動で決めます。

```text
pulse_interval = 1 / abs(PPS)
electrical_tau = L / R
low_speed_stiffness = Kt * I_limit * rotor_teeth
natural_omega = sqrt(low_speed_stiffness / J_total)
mechanical_period = 2*pi / natural_omega

dt_raw = min(
  profile.max_dt,
  pulse_interval / profile.pulse_div,
  electrical_tau / profile.electrical_tau_div,
  mechanical_period / profile.mechanical_period_div
)
```

プロファイルは以下です。

| プロファイル | max dt | min dt | pulse分割 | L/R分割 | 機械周期分割 | 最大ループ | 表示点目安 |
|---|---:|---:|---:|---:|---:|---:|---:|
| 標準 | 16 us | 1.5 us | 16 | 18 | 50 | 350,000 | 1,000 |
| 高精度 | 8 us | 0.8 us | 28 | 26 | 80 | 700,000 | 1,800 |
| 検証用 | 4 us | 0.4 us | 44 | 36 | 120 | 1,200,000 | 3,200 |
| 比較用 | 120 us | 6 us | 4 | 6 | 14 | 45,000 | 140 |

IC比較欄は19件分を毎回走らせるため、比較用プロファイルで粗く計算します。本体の時間応答は既定で高精度です。

最大ループ数または最小刻みに当たった場合は、モデルレビュー欄に注意を出します。これは「計算できていない」という意味ではなく、高PPS・低インダクタンス・軽慣性などの条件で、より細かい検証が必要という意味です。

## 指令パルスとマイクロステップ

基本ステップ角から1回転あたりのフルステップ数を求めます。

```text
steps_per_rev = 360 / step_angle_deg
rotor_teeth = steps_per_rev / 4
microstep_electrical_angle = (pi / 2) / microsteps
```

PPSは加速度制限を受けます。

```text
pps_now = min(abs(target_pps), accel_pps2 * t)
```

STEP入力は連続ランプではなく、パルスとして積算します。パルスが発生するたびに、電気角の指令値を1マイクロステップ進めます。速度グラフには、瞬時速度の微小振動を見やすくするため、数ms幅の表示用移動平均 `rpmAvg` と、加速度制限後の指令ランプ `cmd ramp` を表示します。積分自体にはこの移動平均を使いません。


## 表示サンプル数とエイリアシング

表示用サンプル数は、ユーザー設定値とは別に「フルステップ周期あたり約8点」の自動下限を持ちます。これを下回る間引きでは、サンプル周期とステップ周期の干渉で、実際には安定している速度がグラフ上で低周波のうねり（エイリアシング）として見えます。自動で増やした場合はモデルレビュー欄に通知し、上限10,000点でも8点/フルステップを確保できない場合は警告を出します。後述の通り、定常統計の数値は表示サンプルではなく積分の全刻みから計算するため、サンプル数設定の影響を受けません。

計算時間は50 ms〜10,000 msで、UI入力範囲と内部範囲は一致しています。長時間設定では最大ループ数の制約でdtが粗くなる場合があり、その際は従来通りソルバ制約の注意を出します。

## 表示用の平均化と定常評価

時間積分は瞬時値で行い、表示と評価だけに平均化をかけます。

```text
full_step_rate = abs(PPS) / microsteps
motion_window = clamp(4 / full_step_rate, 12 ms, 150 ms)
torque_window = clamp(4 / full_step_rate, 8 ms, 120 ms)
```

速度、追従誤差、負荷角、電流ベクトルは `motion_window` で移動平均と移動リップルRMSを作ります。リップルRMSは窓内で平均成分を除いた振動のRMS、つまり `sqrt(mean(x²) − mean(x)²)` です。DC込みのRMSは定常走行中ほぼ |平均| に一致して振動の情報を持たないため、振動確認の目的に合わせてこの定義にしています。トルクと必要トルクは熱等価・余裕評価の意味でDC込みRMSを維持し、電流追従誤差も追従評価としてDC込みRMSです。これは選定時の読みやすさのためで、ソルバ内部の物理状態をなまらせるものではありません。移動統計は累積和（prefix sum）で計算し、系列あたり O(N) です。

定常評価区間の統計（平均、絶対値平均、リップルRMS、p-p）は、表示用の間引きサンプルからではなく、積分ループ内の全刻みからオンラインで集計します。間引きサンプル経由ではエイリアシングにより統計値そのものがサンプル数設定に依存してしまうためです。周期平均(*Avg)系列の定常統計は表示曲線の説明値なので、従来通りサンプルから計算します。

定常評価区間は、加速完了後に数フルステップ分待った後から終端までです。加速が終わらない短い条件では、終端側の区間を暫定的に使います。

```text
steady_start = accel_time_to_target + 2 * torque_window
steady_stats = time_weighted_mean(samples, steady_start, end)
```

定常区間では、平均、絶対値平均、RMS、p-p値を分けて表示します。瞬時トルクや瞬時速度が振動していても、選定判断では定常区間の平均・RMSと速度-トルク曲線上の余裕を優先して見ます。

## 電流指令

2相の理想電流指令は正弦波です。

```text
Ia_target = I_limit * cos(command_electrical_angle)
Ib_target = I_limit * sin(command_electrical_angle)
```

5相はUI上の入力だけ残していますが、現版の運動方程式には反映していません。5相を選んだ場合は注意を出します。

## 逆起電力

簡易的に、トルク定数と逆起電力定数を同一値として扱います。

```text
Kt = holding_torque / (sqrt(2) * rated_current)
Ke = Kt
rotor_electrical_angle = theta * rotor_teeth
BemfA = -Ke * omega * sin(rotor_electrical_angle)
BemfB =  Ke * omega * cos(rotor_electrical_angle)
```

カタログ保持トルクは2相励磁（Ia = Ib = I_rated）での値であり、そのときの電流ベクトルの大きさは sqrt(2)·I_rated です。正弦波マイクロステップ指令の |I_vector| = I_limit と整合させるには Kt = T_hold / (sqrt(2)·I_rated) が必要で、T_hold / I_rated とすると正弦波駆動の利用可能トルクを約1.41倍過大評価します（「マイクロステップ駆動の最大トルクは保持トルクの約70.7%」という周知の関係と矛盾します）。それでも、励磁方式・電流定義・相波形まで同定したモデルではなく、速度が上がるほど電流追従が悪くなる傾向を比較するための近似です。

## 巻線電流

相電流は巻線のR/L、逆起電力、VM、ドライバのdecay/chopper特性で更新します。

```text
error = I_target - I_actual
desired_di_dt = error * control_bandwidth
max_rise_di_dt = (VM_effective - R * I_actual - Bemf) / L
max_fall_di_dt = (-VM_effective * decay_factor - R * I_actual - Bemf) / L
di_dt = clamp(desired_di_dt, max_fall_di_dt, max_rise_di_dt)
I_next = I_actual + di_dt * dt
```

平均値チョッパモデルなので、目標電流に向かう方向の数値オーバーシュートは目標値で止めます。また、実ドライバの電流制限を模擬するため、相電流には有限の保護上限を入れています。

```text
I_cap = max(0.12 A, I_limit * 約1.2〜1.4)
```

旧版では表示専用の高周波チョッパリップルをサンプル波形へ重ねていましたが、表示サンプリングとのエイリアシングでジャギーに見えやすいため、現版では重ねていません。現在の相電流グラフは、PWM周期内平均の相電流として表示します。チョッパリップルを本当に見るには、PWM周期より十分細かい別ソルバが必要です。

`VM_effective` は電源電圧、ドライバの電圧利用率、Rds(on)による電圧降下から見積もります。

```text
VM_effective = VM * voltage_utilization - abs(I) * Rds_total
```

`decay_factor` と `control_bandwidth` はモードで変わります。実装は `app.js` の `getControlProfile()` に集約しています。

| 分類 | decay_factor | bandwidth係数 | VM利用率 | ripple係数 | 意味 |
|---|---:|---:|---:|---:|---|
| pure slow | 0.18 | 0.42 | 0.90 | 0.028 | 電流下降をかなり遅くする |
| mixed/slow automatic | 0.48 | 0.72 | 0.90 | 0.023 | slowとmixedの中間 |
| mixed | 0.62 | 0.92 | 0.90 | 0.021 | 基準的な電流制御 |
| fast | 0.96 | 1.05 | 0.90 | 0.034 | 電流下降を速くする |
| SpreadCycle系 | 0.86 | 1.18 | 0.94 | 0.015 | 電流追従を優先 |
| Smart Tune系 | 0.78 | 1.12 | 0.92 | 0.012 | 自動decayとしてやや良好に評価 |
| advanced/dynamic mixed | 0.82 | 1.08 | 0.92 | 0.016 | 動的mixed decay相当 |
| StealthChop系 | 0.34 | 0.55 | 0.82 | 0.010 | 静音寄りで高速追従を抑える |

## PWM/チョッパ周波数とPPS

各ドライバICには、公開データシートから取れたPWM/チョッパ周波数の範囲または目安値を持たせています。固定周波数型、PWM_FREQ設定型、固定OFF時間型、外付けRC/OSC型が混在するため、すべてを同じ意味の「固定PWM周波数」とは扱いません。

UIの「チョッパ周波数をIC推奨値へ自動」がONの場合、選択中のICとモードから代表的な周波数へ更新します。これはデータシート上の典型値、設定範囲の中央値、または実装依存ICの比較用代表値です。実基板のROSC/TOFF/SPI/ファーム設定が分かる場合は、自動をOFFにしてその値を入力します。

```text
pwm_hz = chopper_kHz * 1000
pwm_per_step_pulse = pwm_hz / abs(PPS)
pwm_per_full_step = pwm_per_step_pulse * microsteps
pwm_per_electrical_cycle = pwm_per_full_step * 4
```

`PWM/PPS` は1つのSTEP入力パルス、つまり1 microstep更新あたりに何回チョッパ周期が回るかを示します。

- `PWM/PPS < 2`: 電流指令更新に対してチョッパ周期が少なすぎる限界域
- `PWM/PPS < 8`: 高速microstepで相電流が目標正弦波に遅れやすい注意域
- `PWM/PPS >= 8`: PWM周期数だけを見る限りは大きな注意なし

ただし、`PWM/PPS` が十分大きくても、巻線インダクタンスが大きい、VMが低い、逆起電力が大きい、slow decayで電流下降が遅い、などの条件では電流追従は崩れます。最終的には、積分後の相電流誤差、逆起電力比、負荷角、速度応答を合わせて見ます。

## トルク

電磁トルクは、ロータ電気角に対するq軸電流から計算します。

```text
Iq = -Ia * sin(rotor_electrical_angle) + Ib * cos(rotor_electrical_angle)
T_em = Kt * Iq * saturation
```

定格電流を大きく超えた領域は単純比例させず、弱い飽和係数を入れています。

```text
saturation = 1 / (1 + max(0, abs(Iq) / rated_current - 1.15)^2 * 0.4)
```

ディテントトルクは簡易的な周期トルクとして加えます。

```text
T_detent = -detent_torque * sin(4 * rotor_electrical_angle)
T_motor = T_em + T_detent
```

## ギアと負荷

出力側慣性と負荷はモータ軸へ換算します。

```text
J_reflected = J_load / gear_ratio^2
J_total = J_rotor + J_reflected
T_load_motor = T_load_output / (gear_ratio * gear_efficiency)
B_motor = B_motor_self + B_load_output / gear_ratio^2
```

負荷トルクは、受動的な抵抗トルクとして扱います。ロータが動いているときは回転方向に逆らい、ほぼ停止しているときは静止摩擦のように駆動トルクを打ち消します。これにより、負荷トルクだけで逆方向に加速してしまう不自然な挙動を避けています。重力負荷やばね負荷のように方向が固定される負荷は、まだ厳密には扱っていません。

## 運動方程式

ロータの運動は、粘性項を含む一次系として各刻み内で解析的に更新します。旧版の単純な半陰的オイラーより、粘性が大きい条件や軽慣性条件で発散しにくくなっています。

```text
J * dω/dt = T_motor - T_load - B * ω
```

`B > 0` のときは、刻み内でトルクを一定と見なし、以下の指数解で更新します。

```text
β = B / J
ω_ss = (T_motor - T_load) / B
ω_next = ω_ss + (ω - ω_ss) * exp(-β * dt)
θ_next = θ + ω_ss * dt + (ω - ω_ss) * (1 - exp(-β * dt)) / β
```

`B = 0` に近い場合は、等加速度として更新します。

```text
α = (T_motor - T_load) / J
ω_next = ω + α * dt
θ_next = θ + ω * dt + 0.5 * α * dt^2
```

脱調・極端条件での数値発散を避けるため、角速度には逆起電力から見た無負荷最高速度の目安で保護上限を入れます。

```text
omega_cap = max(200 rad/s, 3 * target_omega, 1.4 * VM_effective / Ke)
```

この保護が入った場合、モデルレビュー欄に注意を出します。保護後の軌道は同期外れ後の定性的な表示です。

## 追従誤差、負荷角、モデルレビュー

このツールは、実機合否を断定する「判定器」ではなく、注意点を出すモデルレビューとして扱います。

指令機械角と実ロータ角の差をフルステップ換算します。

```text
error_steps = (command_mechanical_angle - theta) / (2*pi / steps_per_rev)
```

さらに、ステッピングモータとしてより物理的に見やすい量として、電気角上の負荷角を表示・監視します。

```text
load_angle = normalize(command_electrical_angle - rotor_electrical_angle)
```

- 追従誤差が大きい: パルス数として同期から外れた可能性を見る
- 負荷角が大きい: 同期トルクの安定域に近いかを見る
- 相電流誤差が大きい: VM、L/R、逆起電力、decay設定に対して電流が追えていない可能性を見る
- 逆起電力比が大きい: 高速側トルク低下を疑う
- 熱が高い: ドライバの放熱条件を疑う

表示上は `INFO / CHECK / LIMIT` のラベルを使いますが、これは実機のOK/NG判定ではありません。


## 速度-トルク運転点表示

速度-トルク曲線が未入力の場合でも、時間応答サンプルから以下を計算し、運転点グラフに表示します。

```text
motor_rpm = abs(omega) * 60 / (2*pi)
full_step_pps = motor_rpm / 60 * steps_per_rev
full_step_kpps = full_step_pps / 1000
plot_y = abs(T_motor)
```

この表示は「限界に対して安全か」を単独で示すものではなく、今回の計算が速度-トルク平面のどのあたりを通ったかを示します。カタログ曲線を入力すると、同じグラフ上に曲線、過渡軌跡、定常評価点/終端評価点、指令速度必要点、曲線上限@指令速度を重ねます。

手動運転点は `x, torque_nm, label` 形式で複数点を追加できます。xは現在のグラフ横軸値として使うほか、`rpm`、`full_pps`、`input_pps`、`kpps` などの単位を付けると、現在のステップ角、マイクロステップ数、曲線PPS基準に合わせて換算します。

運転点マーカーは、最終時刻の瞬時状態ではなく、定常評価区間の平均で置きます。x は定常平均rpmの換算値、y は定常|必要トルク|平均（トルク余裕の分母と同じ量）です。終端瞬時値は計算時間の端数（リップル位相）でマーカー位置が動いてしまい、選定図として読みにくいためです。加速が計算時間内に完了しない場合や脱調判定が出た場合は、定常平均が運転点として意味を持たないため、終端点（最終時刻の値）に切り替えて凡例にもその旨を表示します。

トルク時間応答には、チェックを入れた場合だけ、脱出トルク曲線を現在速度で参照した値を破線で重ねます。この線は状態量ではなく、定常速度-トルク曲線から読んだ参考上限です。瞬時トルクと同じ意味ではありません。

## トルク余裕

低速ホールディングトルクを電流制限でスケールし、逆起電力比で高速側をディレーティングします。

```text
available_low_speed = holding_torque * current_limit / rated_current
speed_derate = 1 / (1 + (max_bemf_ratio * 2.2)^2)
torque_margin = available_low_speed * speed_derate / required_motor_torque
```

`required_motor_torque` は負荷トルクと粘性摩擦から見積もります。トルク余裕が小さい場合は、摩擦、共振、個体差、温度上昇、電源低下の分だけ実機で不足しやすくなります。

## 熱モデル

ドライバ損失はRds(on)による導通損を中心にした簡易計算です。

```text
I_rms = sqrt(mean((Ia^2 + Ib^2) / 2))
driver_loss = I_rms^2 * Rds_total * 2
junction_temperature = ambient_temperature + driver_loss * thermal_Rja
```

基板銅箔、放熱ビア、風量、パッケージ差は厳密に扱っていません。IC選定の一次比較用です。

## 代表値表

代表値タブに、内蔵しているモータドライバ代表値とモータ代表値の別表を置いています。ドライバ表はVM範囲、最大電流、実用電流目安、最大マイクロステップ、PWM/chopper目安、Rds合計、熱抵抗目安に加え、どの列が代表値・実装条件依存かを示します。モータ表はステップ角、定格電流、R/L、ホールディングトルク、ロータ慣性、ディテントトルクに加え、`データ状態`、`推定/代表項目`、`根拠/注意` を表示します。色付きセルは推定・代表化・内部仮定を含む値です。

## 注意点

- 実モータの速度トルク曲線、磁気飽和、相互インダクタンス、電流検出遅延、PWM周期内の詳細波形は簡略化しています。
- ドライバICのRds(on)、熱抵抗、実用電流はパッケージと基板で大きく変わります。
- チョッパリップルの実波形、電流センスブランキング、デッドタイム、電源回生は厳密には扱っていません。
- 共振、機械剛性、ベルト、カップリング、負荷変動、静摩擦から動摩擦への遷移は別途実機確認が必要です。
- 実機選定ではメーカーの速度トルク曲線、温度上昇、共振、負荷変動、配線、電源容量を必ず確認してください。

## PPSとRPMの双方向入力

PPSは外部STEP入力のパルスレートとして扱います。RPM欄は、PPSをユーザーに分かりやすくするための換算入力です。どちらかを編集すると、最後に編集した側を基準にもう一方を更新します。

```text
steps_per_rev = 360 / step_angle_deg
rpm = pps / microsteps / steps_per_rev * 60
pps = rpm * steps_per_rev * microsteps / 60
```

マイクロステップまたは基本ステップ角を変えた場合は、最後に編集した側を保持します。たとえばPPSを最後に編集していた場合はRPMを再計算し、RPMを最後に編集していた場合はPPSを再計算します。

数値入力は `type=number` ではなく `text + inputmode=decimal` とし、内部で半角・全角数字、小数点、カンマを正規化してからパースします。これにより `0.1`、`.1`、`０．１` のような入力途中の小数が巻き戻る問題を避けています。

## 波形ズームとサンプル数

時間応答グラフは、全体表示だけでなく時間軸ズームに対応しています。

- グラフを横方向にドラッグ: 選択範囲へズーム
- マウスホイール: カーソル位置を中心にズームイン/アウト
- `拡大`、`縮小`、`全体` ボタン: ボタン操作で時間軸範囲を変更
- ダブルクリック: 全体表示へ戻す

表示用サンプル数は300〜10,000点です。数値積分の内部刻みとは別で、サンプル数を増やしても物理計算の安定条件そのものは変わりません。ただし、細かい振動や加速中のステップ状変化は見やすくなります。

## 速度-トルク曲線入力

メーカーのパルスレート vs トルク曲線や、画像から抽出した近似点をJSONまたはCSVで読み込めます。読み込んだ曲線は、既定では以下に使います。

1. トルク余裕の `available torque` として、目標PPSまたは目標RPMに対応する曲線値を使う。
2. 速度-トルク運転点グラフへの限界線表示と、時間応答の参考上限線（任意表示）。

時間積分中の電磁トルクのクリップは既定で行いません。脱出トルク曲線の高速側低下は、電源電圧・巻線L/R・逆起電力による電流追従限界を織り込んだ定常包絡であり、本ツールは同じ物理を電流モデルで別途解いているため、クリップを併用すると高速側を二重にディレーティングするためです。チェックボックスで安全側の上限包絡としてクリップを有効化できます。曲線が未入力の場合は、従来通りホールディングトルク、電流比、逆起電力比から簡易ディレーティングします。

脱出トルクは本来、ある速度における定常運転限界を表す包絡線であり、時間応答中に独立した状態量として振動するものではありません。そのため、時間応答のトルクグラフには実トルクと出力軸換算トルクを主に表示し、脱出トルクは速度-トルク曲線キャンバス上の曲線上限として扱います。運転点グラフでは「過渡運転軌跡」「定常評価点/終端評価点」「指令速度必要点」「曲線上限@指令速度」を分けて表示します。これにより、瞬時速度の細かな揺れが曲線補間値のギザつきとして見える問題と、必要トルクと利用可能トルクを混同する問題を避けます。

### JSON形式

以下の形式に対応します。複数曲線がある場合、曲線IDを保持し、交点で曲線を入れ替えません。UIのセレクトで使用曲線を選びます。

```json
{
  "graph": {
    "title": "",
    "type": "line_chart",
    "description": "",
    "confidence": 0.0
  },
  "axes": {
    "x": { "label": "Pulse rate", "unit": "pps", "scale": "linear" },
    "y": { "label": "Torque", "unit": "N m", "scale": "linear" },
    "y2": { "label": "", "unit": "", "scale": "linear" }
  },
  "curves": [
    {
      "id": "curve_1",
      "label": "Pull-out torque",
      "y_axis": "y",
      "approx_points": [
        { "x": 0.0, "y": 0.8, "confidence": 0.8 },
        { "x": 1000.0, "y": 0.5, "confidence": 0.8 }
      ]
    }
  ],
  "warnings": []
}
```

x軸の単位が `rpm` を含む場合はモータ軸RPMとして扱い、`pps`、`pulse`、`step/s`、`Hz` を含む場合はPPSとして扱います。PPS基準が明示されていない場合は、カタログ曲線としてフルステップ相当PPSに倒します。STEP入力PPSで測った実測曲線は、UIのPPS基準で「現在のSTEP入力PPS」を選ぶか、JSON/CSVの文脈に `input step` / `microstep` を含めます。y軸は `N m` を基本に、`mN m`、`N cm`、`kgf cm`、`oz in` の簡易換算に対応しています。

### CSV形式

ヘッダ付きCSVでは、以下のような列名を推奨します。

```csv
pps,torque_nm,label
0,0.8,pullout
500,0.72,pullout
1000,0.58,pullout
2000,0.34,pullout
```

RPM軸の場合は `rpm,torque_nm,label` とします。`label` 列がある場合は、同じlabelごとに別曲線として読み込みます。ヘッダがない場合は、1列目をPPS、2列目をN mトルクとして扱います。

### 範囲外の扱い

曲線の最小xより低い、または最大xより高い速度を参照した場合は、端点値で保持します。この場合はモデルレビューに注意を出します。高速側の範囲外を端点保持すると楽観的になることがあるため、実機選定では曲線範囲を十分に広く取ってください。


## Graph Workbench由来の速度-トルク曲線

Graph WorkbenchのプロジェクトJSONでは、軸情報を `graph.axes`、曲線を `graph.curves` または `edited_curves` から読む。`edited_curves` が存在する場合は、ユーザーが編集した点列を優先する。曲線点は `points` または `approx_points` の `x,y` を読む。

パルスレイト軸の単位が `kpulse/s`、`kpps`、`kHz` の場合、内部計算では `pps` に換算する。例えば、元データの `x = 7 kpulse/s` は内部では `7000 pps` である。RPM軸の場合は内部軸を `rpm` とする。

元グラフのx軸が対数軸である場合、補間はxの対数空間で行う。すなわち、2点 `(x1,T1)`, `(x2,T2)` の間で、`log10(x)` に対して線形補間する。これは、メーカーの速度-トルク曲線が対数x軸で読まれる場合に、低速域の曲率を必要以上に潰さないための処理である。

Graph WorkbenchのCSV書き出しは軸メタデータを持たないため、`curve_id,curve_label,y_axis,x,y,confidence,source` 形式では `x` を `kpulse/s`、`y` を `N m` として扱う。単位が異なる場合は、CSVの列名を `pps,torque_nm`、`rpm,torque_nm` のように明示するか、軸情報を保持したJSONプロジェクトを読み込む必要がある。

読み込んだ速度-トルク曲線は、電磁トルクの上限包絡として使う。したがって、脱出トルク曲線を入力した場合は高速域のトルク低下を反映できる。ただし、プルイン限界、共振谷、起動停止シーケンス、ドライバ電流制御条件の違いまでは自動同定しない。

表示上は、カタログ曲線、時間応答から得た実運転軌跡、定常評価点/終端評価点、指令速度必要点、曲線上限@指令速度を分けて表示する。定常評価点のy値は定常評価区間の平均必要トルク、指令速度必要点のy値は指令速度で必要になる計算上のトルク、曲線上限@指令速度のy値は曲線から読んだ利用可能トルク上限である。余裕計算の分子には曲線上限を使い、分母には必要トルクを使う。

カタログ曲線がフルステップ条件である場合、横軸のPPSは現在のマイクロステップ入力PPSではなく、フルステップ相当PPSである。したがって、現在の入力が `input_pps`、マイクロステップ数が `microsteps` のとき、曲線参照用のPPSは以下になる。

```text
curve_pps = input_pps / microsteps
```

この変換を行わないと、1/16マイクロステップ時には速度-トルク曲線を16倍高いパルスレートで参照してしまい、利用可能トルクを過小評価する。逆に、STEP入力PPSで測定された曲線をフルステップ扱いにすると楽観側へずれる。UIの「曲線のPPS基準」で、自動判定、フルステップ相当PPS、現在のSTEP入力PPSを選べる。

## Display/interpretation notes added 2026-06-10

The pull-out torque curve is a steady-state envelope. In the time-response torque tab it is shown only as a dashed reference line derived from current speed. The speed-torque panel is the preferred view: it plots catalog/input curve, transient operating trajectory, steady operating point, target required point, target-speed curve limit, and optional manual points. If no curve is loaded, the same panel still displays the trajectory in full-step-equivalent kpps versus required motor torque.

Known modeling caveat: when a curve is loaded, the solver does not clip electromagnetic torque to the curve envelope by default. This avoids double-derating because the electrical model already includes VM, L/R, BEMF, and current-following limits. The optional clip switch can be used as a conservative envelope check, but it is not a strict transient physical model of loss of synchronism.

## 2026-06-10 追記: トルク平均と負荷計算

時間応答の瞬時トルクは、ロータの進み/遅れ、ディテント、加減速、電流遅れを含むため、正方向運転中でも一時的に負になることがあります。これは必ずしも不具合ではありません。選定で見る主値は、瞬時値ではなく平均必要トルクです。

```text
Tmotor_avg(t) = movingAverage(T_motor, window)
Treq(t) = Tload_passive + Btotal*omega + Jtotal*domega/dt
Treq_avg(t) = movingAverage(Treq, window)
window ≈ clamp(4/fullStepPPS, 8 ms, 120 ms)
```

速度-トルク曲線と比較する運転点は、瞬時トルクピークよりも `|Treq_avg|` または平均モータトルクを優先します。脱出トルク曲線は定常限界包絡であり、時間領域の瞬時飽和値ではないためです。

負荷計算タブでは、直動ベルト/プーリ系について以下を計算します。

```text
F = Fa + m g (sinθ + μ cosθ)
TL_output = F × D/2
TL_motor = F × D / (2η)
J_linear = m × (D/2)^2
Jload = J_linear + Jextra
fullStepPPS = velocity / (πD) × stepsPerRev
inputPPS = fullStepPPS × microsteps

// 加速時間が分かる場合
α = (velocity / (D/2)) / t_acc
Ta = Jtotal × α

// 自起動/f²式に合わせる場合
α = stepAngle_rad × fullStepPPS^2 / 2
Ta = Jtotal × α

TM = (TL + Ta) × Sf
inertiaRatio = Jload / Jrotor
```

2相/5相ステッピングモータの選定では、安全率を2程度に置くのが一般的な目安です。代表例では、トルク値だけでなく安全率と慣性比を同時に確認します。また、負荷慣性比が30倍を超える場合は、起動停止や整定の観点で注意が必要です。


## 速度基準の入力

シミュレータでは目標速度を主設定とします。STEP入力PPSは次式で従属的に計算します。

```text
stepsPerRev = 360 / stepAngleDeg
inputPPS = targetRpm * stepsPerRev * microsteps / 60
fullStepPPS = inputPPS / microsteps
```

そのため、100 rpmを設定した状態で1/8から1/16マイクロステップへ変更すると、機械速度は100 rpmのまま、STEP入力PPSだけが2倍になります。速度-トルク曲線がフルステップ条件の場合は、`fullStepPPS`を使って参照します。

## 負荷計算タブからの反映

負荷計算タブの「シミュレータへ反映」は、速度を主設定として扱います。

```text
rpm = rev_per_sec * 60
input_PPS = rpm * steps_per_rev * microsteps / 60
```

そのため、反映後にマイクロステップを 1/8 から 1/16 へ変更しても、目標rpmは保たれ、STEP入力PPSだけが再計算されます。PPSはドライバへ入るパルス数であり、選定上の目標値は搬送速度またはモータ回転数として扱います。

負荷計算の代表例は、細かい実測値ではなく初期検討用の丸めた値です。ユーザーの装置条件が分かる場合は、質量、摩擦係数、プーリ径、効率、追加慣性、加速時間を置き換えて使います。

## 定常平均の追加

トルク波形は、瞬時値、周期平均、定常区間平均を分けて扱う。

```text
fullStepPPS = inputPPS / microsteps
Tavg_window = clamp(4 / fullStepPPS, 8 ms, 120 ms)
Tmotor_cycle(t) = movingAverage(Tmotor, Tavg_window)
Treq_cycle(t)   = movingAverage(Treq,   Tavg_window)
```

定常評価区間は、目標PPSに到達する時刻と平均化窓から決める。

```text
t_accel_to_target = inputPPS / accelPps2
t_steady_start = t_accel_to_target + 2 * Tavg_window
```

`t_steady_start` がシミュレーション時間内に入らない場合、その条件は定常化前の評価として扱い、終端側の区間を暫定評価に使う。定常区間では、符号付き平均、絶対平均、RMSを別々に計算する。

```text
mean(T)      = ∫T dt / Δt
mean(|T|)    = ∫|T| dt / Δt
rms(T)       = sqrt(∫T^2 dt / Δt)
ripple_rms   = sqrt(rms(T)^2 - mean(T)^2)
```

選定では `mean(|Treq_cycle|)` と `rms(Treq)` を主に確認する。瞬時トルクが負になること自体は、ステッピングモータの電気角・機械角の揺れやディテント、加減速で起こり得るため、単独では不足判定にしない。


## 2026-06-10l 追記: チョッパ自動設定と手動運転点

チョッパ周波数は、ICの種類だけで一意には決まりません。DRV8825のような固定周波数型、TMCのPWM_FREQ/SpreadCycle設定型、TI Smart Tuneの可変OFF時間/リップル制御型、STSPIN820やTB6600の外付け抵抗/OSC設定型が混在します。そのため、このモデルでは「IC比較用の代表値」と「実基板設定値」を分けて扱います。自動ONでは代表値を使い、自動OFFではユーザー入力値をそのまま使います。

手動運転点は計算結果を変えません。曲線グラフに、設計候補、実測点、別条件の点を重ねて読むための表示補助です。単位なしのxは現在表示中のグラフ横軸として扱い、単位付きxは以下のように換算します。

```text
full_step_pps = rpm * steps_per_rev / 60
full_step_pps = full_pps
full_step_pps = input_pps / microsteps
plot_x = rpm_curve ? rpm :
         input_pps_curve ? full_step_pps * microsteps :
         full_step_pps_curve ? full_step_pps :
         full_step_pps / 1000   # 曲線未入力時
```

### 速度-トルク代表点の選択

速度-トルク平面では、次の点を別々に扱う。

- 指令速度必要点: 入力した指令速度と必要トルク。これは「その速度でどれだけ必要か」を示す要求点で、カタログ曲線の上限ではない。
- 曲線上限@指令速度: 同じ指令速度で速度-トルク曲線から読んだ上限トルク。余裕計算の分子側。
- 定常評価点: 定常評価区間の平均速度と定常必要トルク。同期して定常に入った条件で主に読む点。
- 終端評価点: 計算終了時の速度と必要トルク。加速未完了または脱調時の参考点。

UIの「強調する代表点」は、どの点を主に読むかを選ぶための表示設定である。自動では定常評価が成立していれば定常評価点、成立していなければ終端評価点を強調する。

## 負荷計算の減速段

ワークシートの量は機構入力軸（プーリ軸・ねじ軸）基準で計算し、減速比 i とギア効率 η_G でモータ軸へ換算します: 速度×i、トルク÷(i·η_G)、慣性÷i²。機構効率η（ねじ・ベルト）とギア効率η_Gは別の項です。「シミュレータへ反映」では gearRatio=i、gearEfficiency=η_G、loadTorque=機構入力軸トルク（予圧込み）、loadInertia=機構側慣性を渡し、シミュレータ内部の換算と往復一致します。



## 速度の基準軸

目標速度欄は「速度の基準軸」設定で意味が切り替わります。モータ軸基準では入力値がモータ回転数、機構軸基準では入力値がギア出力（機構入力軸）回転数で、モータ回転数 = 入力値 × i です。機構軸基準で減速比を変更した場合、機構軸rpmと機構軸角加速度を固定し、モータ軸rpmとSTEP加速度（pulse/s²）を i に比例して追従させます。基準の切替自体は物理状態を変えず、欄の数値を読み替えるだけです。内部の真実は常にモータ軸STEP入力（pps）に置き、シミュレーションはppsから速度指令を作るため基準軸に依存しません。
