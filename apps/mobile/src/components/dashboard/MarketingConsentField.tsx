import React from 'react';
import { StyleSheet, View } from 'react-native';

import { MARKETING_CONSENT_LABEL } from '../../config';
import { ConsentCheckbox } from '../auth';
import { ProfileInput } from './ProfileInput';

type Props = {
  mode: 'edit' | 'view';
  checked: boolean;
  onToggle: () => void;
};

const ignoreText = () => {};

export const MarketingConsentField: React.FC<Props> = ({
  mode,
  checked,
  onToggle,
}) =>
  mode === 'view' ? (
    <ProfileInput
      mode="view"
      label="Ideas & offers by email"
      value={checked ? 'Subscribed' : 'Not subscribed'}
      onChangeText={ignoreText}
    />
  ) : (
    <View style={styles.container}>
      <ConsentCheckbox checked={checked} onToggle={onToggle}>
        {MARKETING_CONSENT_LABEL}
      </ConsentCheckbox>
    </View>
  );

const styles = StyleSheet.create({
  container: {
    paddingVertical: 12,
  },
});
