import React, { useState } from 'react';
import { Alert, View } from 'react-native';
import { useFinancial } from '../../context/FinancialContext';
import { DEFAULT_PROFILE_NOTE } from '../../context/domains/useCategoriesAndFixedDomain';
import { Button, ModalSheet, TextField } from '../ui';
import { errorMessage, sheetStyles } from '../wallet/sheetStyles';

interface ProfileSheetProps {
  visible: boolean;
  onClose: () => void;
}

/** Edição do perfil local (nome e descrição mostrados em Ajustes). */
export const ProfileSheet: React.FC<ProfileSheetProps> = ({ visible, onClose }) => {
  const { userProfile, updateUserProfile } = useFinancial();
  const [name, setName] = useState(userProfile.name);
  const [email, setEmail] = useState(userProfile.email);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateUserProfile({
        name: name.trim() || 'Usuário',
        email: email.trim() || DEFAULT_PROFILE_NOTE,
      });
      onClose();
    } catch (err) {
      Alert.alert('Não foi possível salvar o perfil', errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalSheet visible={visible} onClose={onClose} title="Editar perfil" subtitle="Fica salvo só neste aparelho">
      <View style={sheetStyles.form}>
        <TextField
          label="Nome"
          value={name}
          onChangeText={setName}
          placeholder="Como quer ser chamado(a)"
          maxLength={40}
        />
        <TextField
          label="Descrição ou e-mail"
          value={email}
          onChangeText={setEmail}
          placeholder="Ex.: Planejamento pessoal"
          autoCapitalize="none"
          maxLength={60}
        />
        <Button label="Salvar" icon="checkmark" size="lg" fullWidth loading={saving} onPress={() => void handleSave()} />
      </View>
    </ModalSheet>
  );
};
