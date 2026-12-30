import type React from 'react';

export interface NativeTimePickerProps {
  visible: boolean;
  value: string;
  onCancel: () => void;
  onConfirm: (hhmm: string) => void;
}

export declare function NativeTimePicker(props: NativeTimePickerProps): React.ReactElement | null;
