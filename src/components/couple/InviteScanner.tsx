import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { colors } from '../../theme/colors';
import { radius } from '../../theme/spacing';
import { Button } from '../ui';

export interface InviteScannerProps {
  disabled: boolean;
  onScanned: (text: string) => void;
  onError: (message: string) => void;
}

/** Lê o QR Code do convite com a câmera. */
export const InviteScanner: React.FC<InviteScannerProps> = ({ disabled, onScanned, onError }) => {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanning, setScanning] = useState(false);

  const start = async () => {
    try {
      const granted = permission?.granted || (await requestPermission()).granted;
      if (granted) setScanning(true);
      else onError('Permita o uso da câmera ou cole o convite no campo abaixo.');
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Cole o convite no campo abaixo.');
    }
  };

  if (!scanning) {
    return <Button label="Abrir a câmera" icon="scan-outline" fullWidth disabled={disabled} onPress={() => void start()} />;
  }
  return (
    <View style={styles.camera}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={(result) => {
          if (!result.data) return;
          setScanning(false);
          onScanned(result.data);
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  camera: { height: 280, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: colors.surfaceSubtle },
});
