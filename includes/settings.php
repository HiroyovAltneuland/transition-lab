<?php
defined( 'ABSPATH' ) || exit;

add_action( 'admin_post_transition_lab_publish', function () {
    if ( ! current_user_can( 'manage_options' ) ) {
        wp_die( 'この設定を変更する権限がありません。' );
    }
    check_admin_referer( 'transition_lab_publish' );
    $settings = transition_lab_validate( isset( $_POST['design'] ) ? wp_unslash( $_POST['design'] ) : array() );
    $result = is_wp_error( $settings ) ? $settings : transition_lab_publish( $settings );
    if ( is_wp_error( $result ) ) {
        $notice = array( 'type' => 'error', 'text' => $result->get_error_message() );
    } else {
        update_option( 'transition_lab_design', array( 'settings' => $settings, 'revision' => $result ), false );
        update_option( 'transition_lab_public', isset( $_POST['transition_lab_public'] ) && '1' === $_POST['transition_lab_public'] );
        $notice = array( 'type' => 'success', 'text' => '設定を保存し、静的CSS・設定JSを公開しました。ページキャッシュやCDNをご利用の場合はキャッシュも削除してください。' );
    }
    set_transient( 'transition_lab_notice_' . get_current_user_id(), $notice, 60 );
    wp_safe_redirect( admin_url( 'options-general.php?page=transition-lab' ) );
    exit;
} );

add_action( 'admin_menu', function () {
    add_options_page( 'Transition Lab', 'Transition Lab', 'manage_options', 'transition-lab', 'transition_lab_render_settings' );
} );
add_action( 'admin_enqueue_scripts', function ( $hook ) {
    if ( 'settings_page_transition-lab' === $hook ) {
        wp_enqueue_script( 'transition-lab-admin', plugin_dir_url( dirname( __DIR__ ) . '/transition-lab.php' ) . 'assets/admin.js', array(), TRANSITION_LAB_VERSION, true );
    }
} );

function transition_lab_render_settings() {
    if ( ! current_user_can( 'manage_options' ) ) {
        return;
    }
    $settings = transition_lab_saved_settings();
    $notice_key = 'transition_lab_notice_' . get_current_user_id();
    $notice = get_transient( $notice_key );
    if ( $notice ) {
        delete_transient( $notice_key );
    }
    ?>
    <div class="wrap"><h1>Transition Lab</h1>
    <?php if ( $notice ) : ?><div class="notice notice-<?php echo esc_attr( $notice['type'] ); ?>"><p><?php echo esc_html( $notice['text'] ); ?></p></div><?php endif; ?>
    <p>保存時に静的CSSと設定JSを書き出します。閲覧中のDBへの問い合わせでアニメーションを動かす方式ではありません。</p>
    <form id="transition-lab-settings" method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
    <input type="hidden" name="action" value="transition_lab_publish">
    <?php wp_nonce_field( 'transition_lab_publish' ); ?>
    <h2>適用範囲</h2>
    <p><label><input type="checkbox" name="transition_lab_public" value="1" <?php checked( get_option( 'transition_lab_public', false ) ); ?>> サイト全体に適用する</label></p>
    <p>オフの場合は管理者ログイン中に <code>?transition_lab=wipe</code> を付けて試せます。</p>
    <h2>テーマ・対象セレクター</h2>
    <p><label for="tl-preset">プリセット</label> <select id="tl-preset" name="design[preset]">
    <?php foreach ( transition_lab_schema()['presets'] as $key => $preset ) : ?>
        <option value="<?php echo esc_attr( $key ); ?>" <?php selected( $settings['preset'], $key ); ?>><?php echo esc_html( $preset['label'] ); ?></option>
    <?php endforeach; ?>
        <option value="custom" <?php selected( $settings['preset'], 'custom' ); ?>>カスタム（手動指定）</option>
    </select></p>
    <p>プリセット選択で下の欄を更新します。保存するまで公開設定は変わりません。auto は候補を順に探索し、見つからない機能だけを停止します。</p>
    <table class="form-table"><tbody>
    <?php foreach ( transition_lab_schema()['selectors'] as $key => $field ) : ?>
        <tr><th scope="row"><label for="tl-selector-<?php echo esc_attr( $key ); ?>"><?php echo esc_html( $field['label'] ); ?></label></th><td>
        <input class="large-text code" type="text" id="tl-selector-<?php echo esc_attr( $key ); ?>" data-tl-selector="<?php echo esc_attr( $key ); ?>" name="design[selectors][<?php echo esc_attr( $key ); ?>]" value="<?php echo esc_attr( $settings['selectors'][ $key ] ); ?>" maxlength="2048" <?php echo $field['optional'] ? '' : 'required'; ?>>
        <p class="description"><?php echo esc_html( $field['allowAuto'] ? 'auto または一意な領域を指定。' : ( 'navigation' === $key ? 'ページ全体から一意なナビを指定。' : 'コンテンツのルート要素の内側で検索。' ) ); ?> <?php echo esc_html( 'imageWrappers' === $key ? '空欄なら選択した画像を自動で包みます。' : ( $field['optional'] ? '空欄ならこの機能を停止します。' : '' ) ); ?></p></td></tr>
    <?php endforeach; ?>
    </tbody></table>
    <p id="tl-selector-status" role="status"></p>
    <p>出現対象が空欄の場合は出現演出を停止します。有効な出現対象には、画像対象も自動で追加されます。画像の既存ラッパーは対象画像を含む最も近い要素を使います。</p>
    <p><a href="<?php echo esc_url( home_url( '/?transition_lab=wipe' ) ); ?>" target="_blank" rel="noopener">保存済み設定でサイトを開き、診断する</a></p>
    <h2>配色</h2><p>使用する行だけにチェックを入れます。上から順に循環します。色はピッカーから変更できます。</p>
    <table class="widefat striped" style="max-width:720px"><thead><tr><th>順番</th><th>使用</th><th>左の色</th><th>右の色</th><th>プレビュー（保存済み）</th></tr></thead><tbody>
    <?php foreach ( $settings['paletteRows'] as $index => $row ) : ?>
        <tr><td><?php echo (int) $index + 1; ?></td><td><input aria-label="<?php echo esc_attr( '配色' . ( $index + 1 ) . 'を使用' ); ?>" type="checkbox" name="design[paletteRows][<?php echo (int) $index; ?>][enabled]" value="1" <?php checked( $row['enabled'] ); ?>></td>
        <?php foreach ( array( 'from' => '左', 'to' => '右' ) as $side => $label ) : ?>
            <td><input type="color" aria-label="<?php echo esc_attr( '配色' . ( $index + 1 ) . 'の' . $label . 'の色' ); ?>" name="design[paletteRows][<?php echo (int) $index; ?>][<?php echo esc_attr( $side ); ?>]" value="<?php echo esc_attr( $row[ $side ] ); ?>"> <code><?php echo esc_html( $row[ $side ] ); ?></code></td>
        <?php endforeach; ?>
        <td><span aria-hidden="true" style="display:block;width:140px;height:26px;background:linear-gradient(90deg,<?php echo esc_attr( $row['from'] ); ?>,<?php echo esc_attr( $row['to'] ); ?>)"></span></td></tr>
    <?php endforeach; ?>
    </tbody></table>
    <h2>大きさ・時間・濃さ</h2><p>秒数を0にするとその段階を省略します。拡大率100%で拡大なし、110%で10%拡大です。</p>
    <table class="form-table"><tbody>
    <?php foreach ( transition_lab_fields() as $key => $field ) : ?>
        <tr><th scope="row"><label for="tl-<?php echo esc_attr( $key ); ?>"><?php echo esc_html( $field[0] ); ?></label></th><td><input class="small-text" id="tl-<?php echo esc_attr( $key ); ?>" type="number" name="design[<?php echo esc_attr( $key ); ?>]" min="<?php echo esc_attr( $field[2] ); ?>" max="<?php echo esc_attr( $field[3] ); ?>" step="<?php echo esc_attr( $field[4] ); ?>" value="<?php echo esc_attr( $settings[ $key ] ); ?>" required> <?php echo esc_html( $field[5] ); ?> <span class="description">初期値: <?php echo esc_html( $field[1] ); ?></span></td></tr>
    <?php endforeach; ?>
    </tbody></table>
    <?php submit_button( '保存して反映（CSS・設定JSを公開）' ); ?>
    </form></div>
    <?php
}
