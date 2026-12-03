<script setup lang="ts">
import { computed } from "vue";
import { showValue } from "@/shared/workbench/display";
import IconLocation from "~icons/ep/location";
import IconPicture from "~icons/ep/picture";
import IconVideoCamera from "~icons/ep/video-camera";
const props = defineProps<{
  row: Record<string, unknown>;
}>();
function timeText(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  const s = String(value).trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})/);
  return m ? `${m[1]} ${m[2]}` : s;
}
function yesNo(value: unknown): string {
  if (value === null || value === undefined || value === "") return "";
  const s = String(value).trim();
  if (s === "1" || s.toLowerCase() === "true") return "是";
  if (s === "0" || s.toLowerCase() === "false") return "否";
  return s;
}
function cell(value: unknown): string {
  return showValue(value);
}
function checkedSet(value: unknown): Set<string> {
  const raw = value === null || value === undefined ? "" : String(value).trim();
  return new Set(
    raw
      ? raw
          .split(",")
          .map(c => c.trim())
          .filter(Boolean)
      : []
  );
}
const LEVEL: Record<string, string> = { "1": "普通", "2": "急", "3": "特急" };
const EQUIP_TYPE_OPTIONS = [
  { code: "1", label: "闸门" },
  { code: "3", label: "排气阀" },
  { code: "2", label: "消火栓" },
  { code: "5", label: "井盖" },
  { code: "4", label: "排泥阀" },
  { code: "6", label: "井室变动" }
];
const COVER_CHANGE_OPTIONS = [
  { code: "1", label: "清井" },
  { code: "2", label: "拆井" },
  { code: "3", label: "砌井" },
  { code: "4", label: "更换井盖" },
  { code: "5", label: "平整路面" },
  { code: "6", label: "其他" }
];
const FAULT_REASON_OPTIONS = [
  { code: "1", label: "跑水" },
  { code: "2", label: "功能失效" },
  { code: "3", label: "配件老化生锈" },
  { code: "4", label: "设施掩埋" },
  { code: "5", label: "井室占压" },
  { code: "6", label: "其他" }
];
const r = computed(() => props.row ?? {});
const equipChecked = computed(() => checkedSet(r.value.Equip_Type));
const coverChecked = computed(() => checkedSet(r.value.Cover_Change));
const faultChecked = computed(() => checkedSet(r.value.Fault_Reason));
const hasImage = computed(() =>
  Boolean(
    String(r.value.Image ?? "").trim() || String(r.value.Batch_Num ?? "").trim()
  )
);
const hasVideo = computed(() => Boolean(String(r.value.Video ?? "").trim()));
const leftRows = computed(() => [
  { label: "派单时间", text: timeText(r.value.Send_Time) },
  { label: "维修时限", text: cell(r.value.Repaired_Limit) },
  {
    label: "紧急程度",
    text: LEVEL[String(r.value.Event_Level)] || cell(r.value.Event_Level)
  },
  { label: "维护处理地址", text: cell(r.value.Addr), loc: true },
  { label: "事故概况", text: cell(r.value.Accid_Desc), tall: true },
  { label: "预计完成时间", text: timeText(r.value.Plan_End_Time) },
  { label: "是否停水", text: yesNo(r.value.Is_Cut) },
  { label: "计划完成时间", text: timeText(r.value.Cut_Limittime) },
  { label: "追加停水时间", text: timeText(r.value.Add_Time) }
]);
const midTimeRows = computed(() => [
  { label: "关阀时间", text: timeText(r.value.Shut_Valve_Time) },
  { label: "通水时间", text: timeText(r.value.Run_Water_Time) }
]);
const rightRows = computed(() => [
  { label: "车辆", text: cell(r.value.Car) },
  { label: "车次", text: cell(r.value.CarNum) },
  { label: "行驶里程", text: cell(r.value.Total_Mileage) },
  { label: "职工人数", text: cell(r.value.Person_Num) },
  { label: "劳务分包人数", text: cell(r.value.Subpackage_Num) },
  { label: "材料", text: cell(r.value.Material) },
  { label: "施工分包成本", text: cell(r.value.Subpackage_Cost) },
  { label: "是否超时", text: yesNo(r.value.Is_Delay) },
  { label: "超时理由", text: cell(r.value.Delay_Reason), tall: true },
  { label: "执行人员", text: cell(r.value.OperatorName) }
]);
</script>

<template>
  <div class="wb-eq-sheet">
    <div class="wb-eq-sheet__title">
      <span>设施维修单</span>
      <code>{{ cell(r.Code) }}</code>
    </div>

    <div class="wb-eq-sheet__cols">
      <table class="wb-eq-table">
        <tbody>
          <tr v-for="item in leftRows" :key="item.label">
            <th>{{ item.label }}</th>
            <td :class="{ 'is-tall': item.tall }">
              <div class="wb-eq-field" :class="{ 'is-box': item.tall }">
                <IconLocation v-if="item.loc" class="wb-eq-field__loc" />
                <span>{{ item.text }}</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <table class="wb-eq-table">
        <tbody>
          <tr v-for="item in midTimeRows" :key="item.label">
            <th>{{ item.label }}</th>
            <td>
              <div class="wb-eq-field">
                <span>{{ item.text }}</span>
              </div>
            </td>
          </tr>
          <tr>
            <th>设施维护(维修)方法过程描述</th>
            <td>
              <div class="wb-eq-field is-box">{{ cell(r.Deal_Method) }}</div>
            </td>
          </tr>
          <tr>
            <th>图片详情</th>
            <td>
              <span
                class="wb-eq-media"
                :class="hasImage ? 'is-on' : 'is-off'"
                :title="hasImage ? '有图片附件' : '无图片'"
              >
                <IconPicture />
                <small>{{ hasImage ? "有" : "无" }}</small>
              </span>
            </td>
          </tr>
          <tr>
            <th>视频详情</th>
            <td>
              <span
                class="wb-eq-media"
                :class="hasVideo ? 'is-on' : 'is-off'"
                :title="hasVideo ? '有视频' : '无视频'"
              >
                <IconVideoCamera />
                <small>{{ hasVideo ? "有" : "无" }}</small>
              </span>
            </td>
          </tr>
          <tr>
            <th>设施类型</th>
            <td>
              <div class="wb-eq-checks">
                <label v-for="opt in EQUIP_TYPE_OPTIONS" :key="opt.code">
                  <input
                    type="checkbox"
                    :checked="equipChecked.has(opt.code)"
                    disabled
                  />
                  <span>{{ opt.label }}</span>
                </label>
              </div>
            </td>
          </tr>
        </tbody>
      </table>

      <table class="wb-eq-table">
        <tbody>
          <tr>
            <th>井盖变动</th>
            <td>
              <div class="wb-eq-checks">
                <label v-for="opt in COVER_CHANGE_OPTIONS" :key="opt.code">
                  <input
                    type="checkbox"
                    :checked="coverChecked.has(opt.code)"
                    disabled
                  />
                  <span>{{ opt.label }}</span>
                </label>
              </div>
            </td>
          </tr>
          <tr>
            <th>故障原因</th>
            <td>
              <div class="wb-eq-checks">
                <label v-for="opt in FAULT_REASON_OPTIONS" :key="opt.code">
                  <input
                    type="checkbox"
                    :checked="faultChecked.has(opt.code)"
                    disabled
                  />
                  <span>{{ opt.label }}</span>
                </label>
              </div>
            </td>
          </tr>
          <tr v-for="item in rightRows" :key="item.label">
            <th>{{ item.label }}</th>
            <td :class="{ 'is-tall': item.tall }">
              <div class="wb-eq-field" :class="{ 'is-box': item.tall }">
                <span>{{ item.text }}</span>
              </div>
            </td>
          </tr>
        </tbody>
      </table>
    </div>

    <p class="wb-eq-sheet__note">
      以上数值由手机端施工回填，调度端只读查看；核对无误后在工作台点击「完工」结束流程。
    </p>
  </div>
</template>

<style lang="scss" scoped>
.wb-eq-sheet {
  font-size: 12px;
  color: var(--el-text-color-primary);

  &__title {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 12px;
    margin-bottom: 0;
    color: #fff;
    font-weight: 700;
    letter-spacing: 1px;
    background: #4a90d9;
    border: 1px solid #3d7fc4;

    code {
      font-weight: 400;
      color: #eaf3ff;
      letter-spacing: 0;
    }
  }

  &__cols {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    border: 1px solid #c9d6e4;
    border-top: 0;

    > .wb-eq-table + .wb-eq-table {
      border-left: 1px solid #c9d6e4;
    }
  }

  &__note {
    margin: 10px 0 0;
    color: var(--el-text-color-secondary);
    line-height: 1.5;
  }
}

.wb-eq-table {
  width: 100%;
  border-collapse: collapse;
  table-layout: fixed;

  th,
  td {
    border-bottom: 1px solid #c9d6e4;
    padding: 3px 5px;
    vertical-align: middle;
    line-height: 1.4;
  }

  th {
    width: 42%;
    color: var(--el-text-color-regular);
    font-weight: 400;
    background: #f4f8fc;
    text-align: left;
  }

  td {
    background: #fff;
    word-break: break-all;
  }

  tr:last-child th,
  tr:last-child td {
    border-bottom: 0;
  }

  td.is-tall {
    vertical-align: top;
  }
}

.wb-eq-field {
  min-height: 20px;
  display: flex;
  align-items: center;
  gap: 3px;

  &.is-box {
    min-height: 56px;
    align-items: flex-start;
    padding: 3px 5px;
    border: 1px solid #d5e0ec;
    background: #fcfdff;
    white-space: pre-wrap;
  }

  &__loc {
    color: var(--el-color-danger);
    flex: 0 0 auto;
  }
}

.wb-eq-checks {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 2px 6px;

  label {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    white-space: nowrap;
    cursor: default;
  }

  input[type="checkbox"] {
    width: 12px;
    height: 12px;
    margin: 0;
    accent-color: var(--el-color-primary);
  }
}

.wb-eq-media {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 16px;

  small {
    font-size: 11px;
  }

  &.is-on {
    color: var(--el-color-primary);
  }

  &.is-off {
    color: var(--el-text-color-placeholder);
  }
}
</style>
