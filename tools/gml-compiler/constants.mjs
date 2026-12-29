// Built-in constants as JavaScript expressions.
const c={c_white:0xffffff,c_black:0,c_red:0xff,c_blue:0xff0000,c_green:0x8000,c_lime:0xff00,c_yellow:0xffff,c_aqua:0xffff00,c_gray:0x808080,c_grey:0x808080,c_dkgray:0x404040,c_dkgrey:0x404040,c_ltgray:0xc0c0c0,c_ltgrey:0xc0c0c0,c_silver:0xc0c0c0,c_maroon:0x80,c_navy:0x800000,c_olive:0x8080,c_orange:0x40a0ff,c_purple:0x800080,c_teal:0x808000,c_fuchsia:0xff00ff,
 fa_left:0,fa_center:1,fa_right:2,fa_top:0,fa_middle:1,fa_bottom:2,noone:-4,all:-3,pi:Math.PI,infinity:'Infinity',NaN:'NaN',
 bm_normal:0,bm_add:1,bm_max:2,bm_subtract:3,bm_zero:1,bm_one:2,bm_src_colour:3,bm_src_color:3,bm_inv_src_colour:4,bm_inv_src_color:4,bm_src_alpha:5,bm_inv_src_alpha:6,bm_dest_alpha:7,bm_inv_dest_alpha:8,bm_dest_colour:9,bm_dest_color:9,bm_inv_dest_colour:10,bm_inv_dest_color:10,bm_src_alpha_sat:11,
 bm_eq_add:0,bm_eq_subtract:1,bm_eq_reverse_subtract:2,
 pr_pointlist:1,pr_linelist:2,pr_linestrip:3,pr_trianglelist:4,pr_trianglestrip:5,pr_trianglefan:6,
 os_unknown:-1,os_windows:0,os_macosx:1,os_ios:3,os_android:4,os_linux:6,os_psvita:12,os_ps4:14,os_xboxone:15,os_switch:21,os_ps5:22,os_switch2:26,
 ev_create:0,ev_destroy:1,ev_alarm:2,ev_step:3,ev_collision:4,ev_keyboard:5,ev_mouse:6,ev_other:7,ev_draw:8,ev_step_normal:0,ev_step_begin:1,ev_step_end:2,ev_draw_normal:0,ev_draw_begin:72,ev_draw_end:73,ev_user0:10,ev_user1:11,ev_user2:12,ev_user3:13,ev_user4:14,ev_user5:15,ev_animation_end:7,
 ds_type_map:1,ds_type_list:2,ds_type_stack:3,ds_type_queue:4,ds_type_grid:5,ds_type_priority:6,
 vk_nokey:0,vk_anykey:1,vk_backspace:8,vk_tab:9,vk_enter:13,vk_return:13,vk_shift:16,vk_control:17,vk_alt:18,vk_escape:27,vk_space:32,vk_pageup:33,vk_pagedown:34,vk_end:35,vk_home:36,vk_left:37,vk_up:38,vk_right:39,vk_down:40,vk_printscreen:44,vk_insert:45,vk_delete:46,vk_lshift:160,vk_rshift:161,vk_lcontrol:162,vk_rcontrol:163,vk_lalt:164,vk_ralt:165,vk_multiply:106,vk_add:107,vk_subtract:109,vk_decimal:110,vk_divide:111,
 gp_face1:32769,gp_face2:32770,gp_face3:32771,gp_face4:32772,gp_shoulderl:32773,gp_shoulderr:32774,gp_shoulderlb:32775,gp_shoulderrb:32776,gp_select:32777,gp_start:32778,gp_stickl:32779,gp_stickr:32780,gp_padu:32781,gp_padd:32782,gp_padl:32783,gp_padr:32784,gp_axislh:32785,gp_axislv:32786,gp_axisrh:32787,gp_axisrv:32788,
 cr_none:-1,cr_default:0,path_action_stop:0,path_action_restart:1,path_action_continue:2,path_action_reverse:3,mb_left:1,mb_right:2,mb_middle:3,
 buffer_fixed:0,buffer_grow:1,buffer_wrap:2,buffer_fast:3,buffer_string:11,audio_sfx:0,
 audio_falloff_none:0,audio_falloff_inverse_distance:1,audio_falloff_inverse_distance_clamped:2,audio_falloff_linear_distance:3,audio_falloff_linear_distance_clamped:4,audio_falloff_exponent_distance:5,audio_falloff_exponent_distance_clamped:6,
};
for(let i=1;i<=12;i++)c['vk_f'+i]=111+i;for(let i=0;i<10;i++)c['vk_numpad'+i]=96+i;
export const CONSTANTS=new Map(Object.entries(c).map(([k,v])=>[k,String(v)]));
