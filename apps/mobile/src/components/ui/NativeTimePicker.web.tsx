export interface NativeTimePickerProps {
  visible: boolean;
  value: string;
  onCancel: () => void;
  onConfirm: (hhmm: string) => void;
}

/** Web uses the custom Stitch v3 visual time picker inside TimePickerField. */
export function NativeTimePicker(_props: NativeTimePickerProps) {
  return null;
}
