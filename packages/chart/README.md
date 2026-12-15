# @h6s/chart

차트의 원본 데이터와 필드 매핑을 검증하고, 화면에 그릴 값을 계산하는 헤드리스 차트 라이브러리입니다.
하나의 `ChartInput<Row>`에 `data`와 `spec`을 전달합니다. 같은 데이터에서 `spec`을 바꾸면 다른 차트를 표현할 수 있습니다.

현재 제공하는 기능은 **입력 타입, 런타임 검증, 차트 모델 계산, 상태 관리와 replay, React 훅**입니다. 13가지 차트 종류를 모두 지원합니다. 렌더링 컴포넌트와 확대 영역 상태는 제공하지 않습니다.

## 사용 예제

```ts
import { assertChartInput, type ChartInput } from "@h6s/chart";

interface SalesRow {
  id: string;
  month: string;
  channel: "online" | "offline";
  revenue: number | null;
}

const input = {
  data: {
    keyField: "id",
    rows: [
      { id: "jan-online", month: "2026-01", channel: "online", revenue: 120 },
      { id: "jan-offline", month: "2026-01", channel: "offline", revenue: null },
    ],
  },
  spec: {
    type: "bar",
    x: { field: "month", type: "ordinal" },
    y: { field: "revenue", type: "quantitative" },
    series: { field: "channel" },
  },
} satisfies ChartInput<SalesRow>;

// 타입 검사로 알 수 없는 ID 중복, 비정상 숫자 등도 검증합니다.
assertChartInput(input);

// 같은 행 데이터를 선 차트의 입력으로 사용할 수 있습니다.
const lineInput = {
  data: input.data,
  spec: { ...input.spec, type: "line" },
} satisfies ChartInput<SalesRow>;
```

`month`는 x축, `revenue`는 y축, `channel`은 시리즈를 묶는 기준입니다.
시리즈별 배열을 따로 만들지 않고 모든 관측값을 평평한 `rows` 배열에 넣습니다.

## 기본 타입

```ts
type ChartValue = string | number | boolean | null;
type ChartRow = Readonly<Record<string, ChartValue>>;

interface ChartData<Row extends Record<keyof Row, ChartValue> = ChartRow> {
  readonly keyField: FieldOf<Row, string>;
  readonly rows: readonly Readonly<Row>[];
}

interface ChartInput<
  Row extends Record<keyof Row, ChartValue> = ChartRow,
  Spec extends ChartSpec<Row> = ChartSpec<Row>,
> {
  readonly data: ChartData<Row>;
  readonly spec: Spec;
}
```

| 공개 타입 | 역할 |
| --- | --- |
| `ChartValue`, `ChartRow` | 행에 들어갈 수 있는 기본값과 읽기 전용 행 |
| `ChartData<Row>` | 안정적인 행 ID 필드와 원본 행 배열 |
| `FieldOf<Row, Value>` | 값이 `Value`에 해당하는 필드 이름만 선택 |
| `FieldBinding<Row>` | 필드의 값 타입과 차트에서의 의미를 연결 |
| `Quantitative<Row>` | 수치 필드 연결 |
| `Category<Row>` | 명목·순서형 범주 필드 연결 |
| `SeriesBinding<Row>` | 문자열 필드를 시리즈 식별자로 연결 |
| `StackMode` | 막대·영역 차트의 누적 방식 |
| `ChartSpec<Row>` | 차트 종류에 따라 필요한 필드를 구분하는 유니온 |
| `ChartSpecOf<Row, Type>` | 특정 차트 종류의 `spec`. 예: `ChartSpecOf<SalesRow, "bar">` |
| `ChartInput<Row, Spec>` | 데이터와 매핑을 하나로 묶는 최상위 입력 |

`ChartInput<SalesRow>`처럼 구체적인 행 타입을 지정하면 필드 자동완성과 값 타입 검사를 제공합니다.
인덱스 시그니처가 없는 일반 `interface`도 사용할 수 있습니다.
행 타입을 생략한 `ChartInput`이나 문자열 인덱스 시그니처가 있는 행 타입은 동적 필드 이름을 허용하므로 런타임 검증이 필요합니다.
동적 입력을 변수에 담을 때는 `satisfies ChartInput` 대신 `const input: ChartInput = ...`로 선언해야 다른 함수에 그대로 전달할 수 있습니다.

## 필드 매핑

| 의미 타입 | 용도 | 허용하는 값 |
| --- | --- | --- |
| `quantitative` | 매출·수량 등 크기 비교 | `number \| null` |
| `temporal` | 시간 축 | UTC epoch milliseconds인 `number \| null` |
| `nominal` | 순서 없는 분류 | `ChartValue` |
| `ordinal` | 순서 있는 분류 | `ChartValue` |
| `series` | 시리즈 그룹과 식별자 | `string` |

숫자도 상품 코드나 등급으로 사용할 수 있으므로 범주 필드에 숫자와 불리언을 허용합니다.
`series`는 `{ field: "channel" }`처럼 작성하며, 필드의 문자열 값을 시리즈 ID로 사용합니다.

```ts
import type { FieldBinding } from "@h6s/chart";

const revenue: FieldBinding<SalesRow> = {
  type: "quantitative",
  field: "revenue",
};

// @ts-expect-error channel은 문자열이므로 수치 필드에 연결할 수 없습니다.
const invalid: FieldBinding<SalesRow> = { type: "quantitative", field: "channel" };

// @ts-expect-error SalesRow에 존재하지 않는 필드입니다.
const typo: FieldBinding<SalesRow> = { type: "quantitative", field: "reveneu" };
```

| `spec.type` | 필수 매핑 | 선택 매핑 |
| --- | --- | --- |
| `line` | `x`, 수치 `y` | `series` |
| `bar`, `area` | `x`, 수치 `y` | `series`, 누적 방식 `stack` |
| `scatter`, `bubble` | `x`, 수치 `y` | 수치 `size`, `series` |
| `pie`, `donut` | 범주 `category`, 수치 `value` | — |
| `radar` | 범주 `category`, 수치 `value` | `series` |
| `heatmap` | `x`, `y`, 수치 `value` | — |
| `boxplot` | 범주 `category`, 수치 `min`, `q1`, `median`, `q3`, `max` | — |
| `candlestick` | `x`, 수치 `open`, `high`, `low`, `close` | — |
| `treemap`, `sunburst` | `parent`, 수치 `value` | — |

위 표의 범주는 `nominal` 또는 `ordinal`입니다. 별도 제한이 없는 `x`, `y`는 네 가지 의미 타입을 모두 사용할 수 있습니다.
버블 차트의 `size`는 선택 속성입니다. 픽셀 단위의 크기와 좌표 계산은 렌더러의 책임입니다.

## 누적

`bar`와 `area`는 `stack: "stacked"`로 시리즈를 누적합니다. 생략하면 `"none"`과 같습니다.

```ts
const stackedInput = {
  data: input.data,
  spec: { ...input.spec, stack: "stacked" },
} satisfies ChartInput<SalesRow>;
```

누적할 때는 같은 `x`와 시리즈를 가진 행이 하나만 있어야 합니다. 행이 여러 개면 앱에서 먼저 집계합니다.
`line`은 `stack`을 허용하지 않으므로 누적 차트를 선 차트로 바꿀 때는 `stack`을 제거합니다.

## 차트 모델

`createChartModel`은 검증된 입력에서 축 순서, 시리즈, 값 범위를 계산합니다. 픽셀 좌표와 색상은 포함하지 않습니다.

```ts
import { createChartModel } from "@h6s/chart";

const model = createChartModel(stackedInput);

model.x.domain; // ["2026-01"]
model.y.domain; // [0, 120]
model.series[0].points[0];
// { rowId: "jan-online", x: "2026-01", y: 120, range: [0, 120], selected: false, row: { ... } }
```

`model`의 타입은 `spec.type`에 따라 달라집니다. 외부 JSON처럼 종류를 미리 알 수 없으면 `model.type`을 확인한 뒤 사용합니다.

### 선·막대·영역

- **x축:** `nominal`과 `ordinal`은 처음 등장한 순서, `temporal`과 `quantitative`는 오름차순입니다. 각 시리즈의 점도 이 순서를 따릅니다.
- **`range`:** 점이 차지하는 y 구간이며 항상 `[작은 값, 큰 값]`입니다. 누적하면 양수는 0 위로, 음수는 0 아래로 쌓입니다. `line`에서는 두 값이 같습니다.
- **그릴 수 없는 점:** y가 `null`이거나, 시간·수치 x가 `null`이거나, 시리즈가 숨겨져 있으면 `range`가 `null`입니다. 점 자체는 목록에 남습니다.
- **y축:** `bar`와 `area`는 항상 0을 포함하고, `line`은 값의 최솟값과 최댓값을 사용합니다. 그릴 값이 없으면 `[0, 0]`입니다.
- **시리즈 ID:** `series` 매핑이 없으면 y 필드 이름을 ID로 사용합니다.

### 나머지 종류

| `model.type` | 그릴 항목 | 계산한 값 |
| --- | --- | --- |
| `scatter`, `bubble` | `series[].points` | 축 범위, 점의 `size`와 `size.domain` |
| `pie`, `donut` | `slices` | 합계 `total`, 비율 `ratio`, 원에서의 시작과 끝 `range` |
| `radar` | `series[].points` | 범주 순서, 0을 포함한 값 범위 |
| `heatmap` | `cells` | 두 축의 순서, 값 범위 |
| `boxplot` | `boxes` | 값 범위, 통계 `stats` |
| `candlestick` | `candles` | x 순서, 가격 범위, 가격 `prices` |
| `treemap`, `sunburst` | `nodes` | 하위 합계 `value`, 깊이 `depth`, 현재 노드에서 차지하는 구간 `range`, 현재 위치 `path` |

- 비율과 구간은 0부터 1 사이의 값입니다. 각도나 사각형 배치는 렌더러가 계산합니다.
- `stats`와 `prices`는 필요한 값이 하나라도 `null`이면 `null`입니다. `pie`와 `donut`은 합계가 0이면 `ratio`와 `range`가 `null`입니다.
- 계층 차트에서 자식이 있는 노드의 `value`는 하위 리프의 합계입니다. 입력에 있던 부모 값은 `row`에 그대로 남습니다.
- `nodes`는 부모가 항상 자식보다 먼저 나오는 평평한 배열입니다.

### 상태 반영

두 번째 인자로 선택하거나 숨긴 ID를 전달할 수 있습니다. 숨긴 시리즈는 `visible: false`로 남고 누적과 y축 범위에서 빠집니다. x축은 그대로 유지됩니다.

```ts
createChartModel(stackedInput, {
  hiddenSeriesIds: ["offline"],
  selectedRowIds: ["jan-online"],
});
```

## 상태와 replay

`createChart`는 입력을 검증하고 선택·숨김 상태를 관리합니다. React에 의존하지 않습니다.

```ts
import { createChart } from "@h6s/chart";

const chart = createChart(stackedInput);

const result = chart.dispatch({ type: "series.visibility.toggle", seriesId: "online" });
// { ok: true, event: { type: "series.visibility.set", seriesId: "online", visible: false } }

chart.getModel(); // 바뀐 상태로 계산한 모델
chart.getEvents(); // 확정된 이벤트 목록
```

| 대상 | 요청 | 확정된 이벤트 |
| --- | --- | --- |
| 시리즈 표시 | `series.visibility.toggle` | `series.visibility.set`과 `visible` |
| 시리즈 선택 | `series.selection.toggle` | `series.selection.set`과 `selected` |
| 행 선택 | `row.selection.toggle` | `row.selection.set`과 `selected` |
| `pie`·`donut` 조각 표시 | `row.visibility.toggle` | `row.visibility.set`과 `visible` |
| `treemap`·`sunburst` 위치 | 없음 | `drilldown.set`과 `nodeId`. 최상위는 `null` |

`set` 형태는 커맨드로도 보낼 수 있습니다. 이미 같은 상태이면 `event`가 `null`이고 기록하거나 구독자에게 알리지 않습니다.
잘못된 커맨드는 예외 대신 `{ ok: false, message }`를 반환하며 차트를 바꾸지 않습니다. `dispatch`는 `unknown`도 받으므로 AI 응답을 그대로 전달할 수 있습니다.

시작 snapshot과 이벤트를 저장하면 같은 상태를 복원할 수 있습니다.

```ts
import { replayChart } from "@h6s/chart";

const saved = JSON.stringify({ initial: chart.getInitialSnapshot(), events: chart.getEvents() });

const { initial, events } = JSON.parse(saved);
const restored = createChart(replayChart<SalesRow>(initial, events));
```

`replayChart`는 결과가 확정된 `set` 이벤트만 받고, 잘못된 snapshot이나 이벤트에는 위치를 포함한 `TypeError`를 던집니다.
`createChart`는 snapshot도 받습니다. 이때 이벤트 목록은 비어 있는 상태로 시작합니다.

## React

React 18 이상에서 `@h6s/chart/react`를 사용합니다. 화면은 `model`을 이용해 직접 그립니다.

```tsx
import { useChart } from "@h6s/chart/react";

function SalesChart() {
  const { model, toggleSeries } = useChart(stackedInput);

  return (
    <ul>
      {model.series.map((series) => (
        <li key={series.id}>
          <button type="button" aria-pressed={series.visible} onClick={() => toggleSeries(series.id)}>
            {series.id}
          </button>
        </li>
      ))}
    </ul>
  );
}
```

| 반환값 | 역할 |
| --- | --- |
| `model` | 현재 상태로 계산한 차트 모델 |
| `toggleSeries(seriesId)` | 시리즈를 표시하거나 숨김 |
| `toggleRow(rowId)` | 행을 선택하거나 선택 해제 |
| `toggleSlice(rowId)` | `pie`·`donut` 조각을 표시하거나 숨김 |
| `drillDown(nodeId)` | `treemap`·`sunburst`의 노드로 이동. `null`이면 최상위로 이동 |
| `chart` | 다른 커맨드를 보내거나 snapshot과 이벤트를 저장할 때 사용 |

- 새 `input` 객체를 전달하면 차트를 다시 만듭니다. 새 입력에서도 유효한 상태는 유지하고 이벤트 기록은 새로 시작합니다. 컴포넌트 안에서 `input`을 만든다면 `useMemo`를 사용합니다.
- 잘못된 `input`은 렌더링 중에 `TypeError`를 던집니다. 외부 데이터는 먼저 `assertChartInput`으로 검증합니다.
- React 밖에서 만든 차트는 `useChartStore(chart)`로 연결합니다. 반환값은 `useChart`와 같습니다.

SVG로 그린 전체 예제는 Storybook의 **Chart → useChart**와 **Chart → Gallery**에서 볼 수 있습니다.

## JSON 입력 검증

```ts
const serialized = JSON.stringify(input);
const restored: unknown = JSON.parse(serialized);

assertChartInput(restored);
// 여기부터 restored는 ChartInput입니다.
```

`assertChartInput(value: unknown): asserts value is ChartInput`은 정상 입력을 변경하지 않고 반환합니다.
잘못된 입력에는 문제 위치를 포함한 `TypeError`를 던집니다. 예를 들어 두 번째 행의 매출 값이 잘못되면 `input.data.rows[1]["revenue"]`를 가리킵니다.
구체적인 업무 타입인 `SalesRow`까지 검증하는 함수는 아니므로 업무 데이터 스키마는 앱에서 별도로 검사합니다.

- `keyField` 값은 고유한 문자열이어야 합니다. 배열 인덱스로 행을 식별하지 않습니다.
- 참조한 필드는 모든 행에 실제로 있어야 합니다. 결측값은 `null`로 명시하고 `0`과 구분합니다.
- `Date`, 함수, `undefined`, `NaN`, `Infinity`, 중첩 객체·배열은 행 값으로 허용하지 않습니다.
- 행 타입의 `revenue?: number`처럼 생략 가능한 속성은 허용하지 않습니다. `revenue: number | null`을 사용합니다.
- 시간 필드는 숫자 여부를 검사합니다. 초와 밀리초를 수치만으로 구별할 수 없으므로 UTC epoch milliseconds 단위는 생산자가 지켜야 합니다.
- `pie`와 `donut`의 값, `scatter`와 `bubble`의 `size`는 음수일 수 없습니다. `null`과 `0`은 허용합니다.
- `heatmap`은 같은 칸에 행이 하나만 있어야 합니다.
- 빈 `rows`는 허용합니다. 이때도 필수 매핑과 입력 구조를 검사하며, 실제 필드·값 검사는 행이 들어왔을 때 수행합니다.
- JSON으로 보존되는 일반 객체와 빈칸 없는 배열을 사용합니다. 접근자, 심벌 속성, 열거되지 않는 속성, 클래스 인스턴스는 허용하지 않습니다.
- `input`, `data`, `spec`, 필드 매핑에는 정의되지 않은 속성을 허용하지 않습니다. 원본 행에는 추가 기본값 필드를 넣을 수 있습니다. TypeScript의 구조적 타입 검사와 별개인 런타임 규칙입니다.

`readonly`는 TypeScript의 변경 방지 계약입니다. 런타임 객체를 동결하지는 않으며, 검증 함수도 원본을 정렬하거나 수정하지 않습니다.

## 계층 데이터

```ts
interface HierarchyRow {
  id: string;
  parentId: string | null;
  amount: number | null;
}

const tree = {
  data: {
    keyField: "id",
    rows: [
      { id: "all", parentId: null, amount: null },
      { id: "online", parentId: "all", amount: 120 },
      { id: "offline", parentId: "all", amount: 90 },
    ],
  },
  spec: {
    type: "treemap",
    parent: { field: "parentId" },
    value: { field: "amount", type: "quantitative" },
  },
} satisfies ChartInput<HierarchyRow>;

assertChartInput(tree);
```

빈 배열을 제외하면 루트는 하나이며, 루트의 부모는 `null`입니다.
모든 부모 ID는 실제 행을 가리켜야 하고, 연결되지 않은 구성 요소를 포함해 순환을 거부합니다.
리프의 값은 음이 아닌 유한한 숫자여야 합니다. 부모 값은 `null` 또는 유한한 숫자를 허용하며, 이 검증 함수는 부모 합계를 계산하거나 덮어쓰지 않습니다.
박스플롯 통계나 캔들 값 사이의 크기 관계 같은 추가 도메인 검증도 앱의 책임입니다.

## 개발 검증

```sh
pnpm --filter @h6s/chart typecheck
pnpm --filter @h6s/chart lint
pnpm --filter @h6s/chart test
pnpm --filter @h6s/chart build
```

타입 오류 회귀는 `typecheck`가, 런타임·계층 검증과 JSON 왕복·원본 불변성은 `test`가 확인합니다.
