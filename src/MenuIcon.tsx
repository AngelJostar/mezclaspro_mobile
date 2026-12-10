import React from 'react';
import { View } from 'react-native';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';

/** Shared size, alignment and state colors for every navigation menu. */
export function MenuIcon({ name, active = false }: { name: React.ComponentProps<typeof Feather>['name']; active?: boolean }) {
  const color = active ? '#136559' : '#686E7B';
  return <View style={{ width: 32, height: 29, alignItems: 'center', justifyContent: 'center' }} accessible={false}>
    {name === 'grid' ? <MaterialCommunityIcons name="map-marker-path" size={28} color={color} /> : name === 'clock' ? <MaterialCommunityIcons name="history" size={29} color={color} /> : <Feather name={name} size={25} color={color} />}
  </View>;
}
