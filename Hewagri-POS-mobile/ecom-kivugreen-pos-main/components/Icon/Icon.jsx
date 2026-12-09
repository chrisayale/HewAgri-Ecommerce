import * as React from 'react';
import { Platform, Text } from 'react-native';

// Platform-safe Icon wrapper
// On web, @expo/vector-icons components render raw text nodes causing "Unexpected text node" warnings
// Wrapping in <Text> on web suppresses this
export const SafeIcon = ({ IconComponent, name, size, color, style, ...props }) => {
  if (Platform.OS === 'web' && IconComponent) {
    return (
      <Text style={[{ fontSize: size, color }, style]} {...props}>
        <IconComponent name={name} size={size} color={color} {...props} />
      </Text>
    );
  }
  return <IconComponent name={name} size={size} color={color} style={style} {...props} />;
};

// Convenience re-exports for common icon sets
export { AntDesign } from '@expo/vector-icons';
export { Entypo } from '@expo/vector-icons';
export { Feather } from '@expo/vector-icons';
export { FontAwesome } from '@expo/vector-icons';
export { FontAwesome5 } from '@expo/vector-icons';
export { Fontisto } from '@expo/vector-icons';
export { Foundation } from '@expo/vector-icons';
export { Ionicons } from '@expo/vector-icons';
export { MaterialCommunityIcons } from '@expo/vector-icons';
export { MaterialIcons } from '@expo/vector-icons';
export { Octicons } from '@expo/vector-icons';
export { SimpleLineIcons } from '@expo/vector-icons';
export { Zocial } from '@expo/vector-icons';

export default SafeIcon;