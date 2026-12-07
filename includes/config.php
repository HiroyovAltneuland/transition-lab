<?php
defined( 'ABSPATH' ) || exit;

function transition_lab_schema() {
    static $schema = null;
    if ( null === $schema ) {
        $schema = json_decode( file_get_contents( dirname( __DIR__ ) . '/config/schema.json' ), true );
    }
    return $schema;
}

function transition_lab_fields() {
    return transition_lab_schema()['fields'];
}

function transition_lab_defaults() {
    $settings = array();
    foreach ( transition_lab_fields() as $key => $field ) {
        $settings[ $key ] = $field[1];
    }
    $settings['paletteRows'] = array();
    foreach ( transition_lab_schema()['palettes'] as $colors ) {
        $settings['paletteRows'][] = array( 'enabled' => true, 'from' => $colors[0], 'to' => $colors[1] );
    }
    $settings['preset'] = transition_lab_schema()['defaultPreset'];
    $settings['selectors'] = transition_lab_schema()['presets'][ $settings['preset'] ]['selectors'];
    return $settings;
}

/** Validate the whole form; never publish a partially valid configuration. */
function transition_lab_validate( $input ) {
    if ( ! is_array( $input ) ) {
        return new WP_Error( 'invalid', '設定の形式が正しくありません。' );
    }
    $clean = array();
    foreach ( transition_lab_fields() as $key => $field ) {
        $value = isset( $input[ $key ] ) ? $input[ $key ] : null;
        if ( ! is_scalar( $value ) || ! is_numeric( $value ) || ! is_finite( (float) $value ) || (float) $value < $field[2] || (float) $value > $field[3] ) {
            return new WP_Error( 'invalid', $field[0] . 'は ' . $field[2] . '〜' . $field[3] . ' の数値を指定してください。' );
        }
        $clean[ $key ] = round( (float) $value, 3 );
    }
    $palette_count = count( transition_lab_schema()['palettes'] );
    if ( ! isset( $input['paletteRows'] ) || ! is_array( $input['paletteRows'] ) || count( $input['paletteRows'] ) !== $palette_count ) {
        return new WP_Error( 'invalid', '配色は' . $palette_count . '行で指定してください。' );
    }
    $enabled = 0;
    foreach ( array_values( $input['paletteRows'] ) as $row ) {
        if ( ! is_array( $row ) ) {
            return new WP_Error( 'invalid', '配色の形式が正しくありません。' );
        }
        foreach ( array( 'from', 'to' ) as $side ) {
            if ( ! isset( $row[ $side ] ) || ! is_string( $row[ $side ] ) || ! preg_match( '/^#[0-9a-fA-F]{6}$/D', $row[ $side ] ) ) {
                return new WP_Error( 'invalid', '色は # と6桁の16進数で指定してください。' );
            }
        }
        $active = isset( $row['enabled'] ) && in_array( $row['enabled'], array( true, 1, '1' ), true );
        $enabled += $active ? 1 : 0;
        $clean['paletteRows'][] = array( 'enabled' => $active, 'from' => strtolower( $row['from'] ), 'to' => strtolower( $row['to'] ) );
    }
    if ( ! $enabled ) {
        return new WP_Error( 'invalid', '少なくとも1組の配色を使用してください。' );
    }
    // Missing selectors identify pre-0.7 settings; preserve the legacy profile.
    $defaults = transition_lab_defaults();
    $selectors = isset( $input['selectors'] ) ? $input['selectors'] : $defaults['selectors'];
    if ( ! is_array( $selectors ) ) {
        return new WP_Error( 'invalid', 'セレクターの形式が正しくありません。' );
    }
    foreach ( transition_lab_schema()['selectors'] as $key => $field ) {
        if ( ! isset( $selectors[ $key ] ) || ! is_string( $selectors[ $key ] ) || strlen( $selectors[ $key ] ) > 2048 || preg_match( '/[\x00-\x1f\x7f]/', $selectors[ $key ] ) ) {
            return new WP_Error( 'invalid', $field['label'] . 'は2048バイト以内のセレクターで指定してください。' );
        }
        $value = trim( $selectors[ $key ] );
        if ( ( '' === $value && ! $field['optional'] ) || ( 'auto' === $value && ! $field['allowAuto'] ) ) {
            return new WP_Error( 'invalid', $field['label'] . 'の指定が正しくありません。' );
        }
        $clean['selectors'][ $key ] = $value;
    }
    $clean['preset'] = 'custom';
    foreach ( transition_lab_schema()['presets'] as $key => $preset ) {
        if ( $preset['selectors'] === $clean['selectors'] ) {
            $clean['preset'] = $key;
            break;
        }
    }
    return $clean;
}

function transition_lab_compile( $settings ) {
    $schema = transition_lab_schema();
    $config = array_intersect_key( $settings, array_flip( $schema['runtimeFields'] ) );
    $config['selectors'] = $settings['selectors'];
    $config['preset'] = $settings['preset'];
    $config['palettes'] = array();
    foreach ( $settings['paletteRows'] as $row ) {
        if ( $row['enabled'] ) {
            $config['palettes'][] = array( $row['from'], $row['to'] );
        }
    }
    $css = ':root{';
    foreach ( $schema['cssVariables'] as $property => $binding ) {
        $css .= $property . ':' . ( $settings[ $binding[0] ] / $binding[1] ) . $binding[2] . ';';
    }
    $css .= '}';
    $js = 'window.transitionLabConfig=' . wp_json_encode( $config, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT ) . ';';
    return array( 'css' => $css, 'js' => $js );
}

function transition_lab_saved_settings( $saved = null ) {
    if ( null === $saved ) {
        $saved = get_option( 'transition_lab_design', array() );
    }
    $validated = transition_lab_validate( isset( $saved['settings'] ) ? $saved['settings'] : array() );
    return is_wp_error( $validated ) ? transition_lab_defaults() : $validated;
}
